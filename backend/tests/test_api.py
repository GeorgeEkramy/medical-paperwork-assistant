"""Hiding details and keeping documents through the HTTP interface."""

import base64

import pytest
from conftest import ARTIFACTS, CSRF, login

DEID = "/api/v1/deidentify"
DOCS = "/api/v1/documents"
FHIR = "/api/v1/fhir/$de-identify"
NOTE = "John Smith, born 04/03/1961, phone +20 100 123 4567, mail j.smith@example.org. BP 120/80."


def test_details_are_replaced_and_clinical_numbers_stay(client, admin):
    answer = client.post(DEID, json={"text": NOTE, "country": "EG"}, headers=admin).json()
    assert answer["text"] == "[NAME], born [DATE], phone [PHONE], mail [EMAIL]. BP 120/80."
    assert answer["counts"] == {"NAME": 1, "DATE": 1, "PHONE": 1, "EMAIL": 1}
    assert NOTE[answer["spans"][0]["start"] : answer["spans"][0]["end"]] == "John Smith"


def test_a_kind_of_detail_can_be_kept_and_bars_used_instead_of_names(client, admin):
    body = {"text": NOTE, "keep": ["DATE"], "style": "mask"}
    text = client.post(DEID, json=body, headers=admin).json()["text"]
    assert "04/03/1961" in text and "Smith" not in text and "██████████" in text


def test_the_same_patient_gets_the_same_stand_ins(client, admin):
    def run(subject, text="John Smith seen 04/03/2024."):
        body = {"text": text, "style": "surrogate", "subject": subject, "country": "GB"}
        return client.post(DEID, json=body, headers=admin).json()["text"]

    assert run("p1") == run("p1") != run("p2")
    assert "Smith" not in run("p1") and "04/03/2024" not in run("p1")


def test_strict_hides_more(client, admin):
    body = {"text": "Smith was reviewed."}
    assert client.post(DEID, json=body, headers=admin).json()["spans"] == []
    strict = client.post(DEID, json=body | {"strictness": "strict"}, headers=admin).json()
    assert strict["text"] == "[NAME] was reviewed."


def test_several_texts_go_in_one_request(client, admin):
    body = {"texts": ["Mona Ali", "no one"]}
    results = client.post(f"{DEID}/batch", json=body, headers=admin).json()["results"]
    assert [r["text"] for r in results] == ["[NAME]", "no one"]


@pytest.mark.parametrize(
    ("body", "sentence"),
    [
        ({"text": ""}, "The text is too short"),
        ({"text": "x" * 20_001}, "The text is too long"),
        ({"text": "a", "country": "Egypt"}, "Country contains characters"),
        ({"text": "a", "style": "rot13"}, "Replacement style is not one of"),
    ],
)
def test_bad_requests_are_explained(client, admin, body, sentence):
    response = client.post(DEID, json=body, headers=admin)
    assert response.status_code == 422 and sentence in response.json()["errors"][0]["detail"]


def test_nobody_hides_details_without_signing_in(client):
    assert client.post(DEID, json={"text": NOTE}).status_code == 401


def test_without_the_model_it_says_so(client, admin):
    client.app.state.models = {}
    response = client.post(DEID, json={"text": NOTE}, headers=admin)
    assert response.status_code == 503 and response.json()["message"]


def test_a_hospital_system_gets_fhir_back_without_the_details(client, admin):
    note = base64.b64encode(b"<p>John Smith reviewed on 04/03/2024.</p>").decode()
    bundle = {
        "resourceType": "Bundle",
        "entry": [
            {
                "resource": {
                    "resourceType": "Patient",
                    "birthDate": "1961-03-04",
                    "gender": "male",
                    "name": [{"family": "Smith"}],
                    "identifier": [{"value": "A-1"}],
                    "address": [{"city": "Giza"}],
                }
            },
            {
                "resource": {
                    "resourceType": "DocumentReference",
                    "status": "current",
                    "subject": {"display": "John Smith"},
                    "description": "Note for Mona Ali",
                    "content": [
                        {"attachment": {"contentType": "text/html", "data": note, "url": "http://x/1"}}
                    ],
                }
            },
        ],
    }
    answer = client.post(f"{FHIR}?style=label", json=bundle, headers=admin).json()
    patient, document = (entry["resource"] for entry in answer["entry"])
    assert patient == {"resourceType": "Patient", "birthDate": "1961", "gender": "male"}
    assert document["description"] == "Note for [NAME]" and "subject" not in document
    attachment = document["content"][0]["attachment"]
    assert base64.b64decode(attachment["data"]).decode().split() == ["[NAME]", "reviewed", "on", "[DATE]."]
    assert set(attachment) == {"contentType", "data"} and "Smith" not in str(answer)


@pytest.mark.parametrize(
    ("body", "sentence"),
    [
        ({"resourceType": "Observation"}, "Send a Patient"),
        ({"resourceType": "Bundle", "entry": [{}] * 51}, "up to 50 entries"),
        (
            {
                "resourceType": "DocumentReference",
                "content": [{"attachment": {"data": "!!", "contentType": "text/plain"}}],
            },
            "not valid base64",
        ),
        (
            {
                "resourceType": "DocumentReference",
                "content": [{"attachment": {"data": "aGk=", "contentType": "application/pdf"}}],
            },
            "Only text attachments",
        ),
    ],
)
def test_a_bad_resource_is_explained(client, admin, body, sentence):
    response = client.post(FHIR, json=body, headers=admin)
    assert response.status_code == 422 and sentence in response.json()["message"]


def test_an_api_key_can_hide_details_but_not_read_documents(client, analyst):
    body = {"name": "records system", "password": "another-long-passphrase"}
    key = client.post("/api/v1/auth/keys", json=body, headers=analyst).json()["key"]
    machine = {"Authorization": f"Bearer {key}"}
    assert client.post(DEID, json={"text": NOTE}, headers=machine).status_code == 200
    assert client.post(FHIR, json={"resourceType": "Patient"}, headers=machine).status_code == 200
    assert client.get(DOCS, headers=machine).status_code == 403


def test_a_document_is_kept_read_and_deleted(client, analyst):
    body = {"title": "March discharge", "kind": "discharge", "text": "[NAME] went home on [DATE]."}
    saved = client.post(DOCS, json=body, headers=analyst)
    assert saved.status_code == 201
    number = saved.json()["id"]
    assert client.get(DOCS, headers=analyst).json()["items"][0]["title"] == "March discharge"
    assert client.get(f"{DOCS}/{number}", headers=analyst).json()["text"] == body["text"]
    assert client.delete(f"{DOCS}/{number}", headers=analyst).status_code == 204
    assert client.get(f"{DOCS}/{number}", headers=analyst).status_code == 404


def test_a_document_still_naming_someone_needs_a_yes(client, analyst):
    body = {"title": "Oops", "kind": "note", "text": "John Smith went home."}
    refused = client.post(DOCS, json=body, headers=analyst)
    assert refused.status_code == 422 and "identifying details" in refused.json()["message"]
    assert client.post(DOCS, json=body | {"confirmed": True}, headers=analyst).status_code == 201


def test_the_measured_results_are_public_without_file_checksums(settings):
    from fastapi.testclient import TestClient

    from app.main import create_app

    if not (ARTIFACTS / "deid/model.onnx").is_file():
        pytest.skip("the model has not been trained yet")
    with TestClient(create_app(settings)) as real:
        meta = real.get("/api/v1/model").json()["deid"]
        assert meta["results"]["test"]["balanced"]["all"]["recall"] > 0.9
        assert "sha256" not in meta
        real.cookies.clear()
        who = login(real)
        body = {
            "text": "Patient Ahmed Hassan was admitted on 12 March 2024. Call 010 1234 5678.",
            "country": "EG",
        }
        answer = real.post(DEID, json=body, headers=who | CSRF).json()
        assert (
            "Hassan" not in answer["text"] and "2024" not in answer["text"] and "5678" not in answer["text"]
        )
