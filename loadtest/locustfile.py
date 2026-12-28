"""Capacity test: every simulated client sends its next request as soon as the last one returns.

    PLAINCHART_ADMIN_PASSWORD=... locust -f loadtest/locustfile.py --headless \\
        --users 30 --spawn-rate 10 --run-time 60s --host http://localhost:8080

Raise the rate limits for the run (see .github/workflows/load-test.yml), or you measure the limiter.
"""

import os

import requests
from locust import HttpUser, constant, events, task

SESSION: dict = {}


NOTE = (
    "Patient Sarah Johnson, 67 years, MRN 4471902, seen on 03/04/2026. Phone (555) 123-4567. "
    "Community acquired pneumonia; amoxicillin 500 mg three times a day. "
)
LETTER = NOTE * 20  # about two pages
PATIENT = {"resourceType": "Patient", "name": [{"family": "Johnson"}], "birthDate": "1959-02-03"}


@events.test_start.add_listener
def sign_in(environment, **_):
    # One shared token: this measures hiding details, not the sign-in limit.
    credentials = {"username": "admin", "password": os.environ["PLAINCHART_ADMIN_PASSWORD"]}
    response = requests.post(f"{environment.host}/api/v1/auth/login", json=credentials, timeout=15)
    response.raise_for_status()
    SESSION["headers"] = {"Authorization": f"Bearer {response.json()['access_token']}"}


class Client(HttpUser):
    wait_time = constant(0)

    def send(self, path: str, body: dict, name: str | None = None):
        return self.client.post(path, json=body, headers=SESSION["headers"], name=name or path)

    @task(10)
    def note(self):
        self.send("/api/v1/deidentify", {"text": NOTE, "country": "US"})

    @task(2)
    def letter(self):
        self.send("/api/v1/deidentify", {"text": LETTER}, "/api/v1/deidentify (two pages)")

    @task(1)
    def batch(self):
        self.send("/api/v1/deidentify/batch", {"texts": [NOTE] * 5, "style": "surrogate"})

    @task(2)
    def fhir(self):
        self.send("/api/v1/fhir/$de-identify", PATIENT)

    @task(1)
    def save_and_remove(self):
        body = {"title": "load", "kind": "note", "text": "Cough, three days.", "confirmed": True}
        saved = self.send("/api/v1/documents", body)
        if saved.ok:  # the list has a limit, so what is added is taken away again
            path = f"/api/v1/documents/{saved.json()['id']}"
            self.client.delete(path, headers=SESSION["headers"], name="/api/v1/documents/{id}")

    @task(2)
    def mine(self):
        self.client.get("/api/v1/documents", headers=SESSION["headers"])

    @task(1)
    def model(self):
        self.client.get("/api/v1/model")
