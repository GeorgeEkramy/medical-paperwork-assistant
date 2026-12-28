import pytest

from plainchart_ml import rules
from plainchart_ml.decode import Span
from plainchart_ml.redact import Redactor


def found(text, country=None):
    return [(text[s.start : s.end], s.label) for s in rules.find(text, country)]


@pytest.mark.parametrize(
    ("country", "text", "value", "label"),
    [
        ("EG", "الرقم القومي 29805120101234 للمريض", "29805120101234", "ID"),
        ("EG", "موبايل ٠١٠١٢٣٤٥٦٧٨", "٠١٠١٢٣٤٥٦٧٨", "PHONE"),
        ("US", "SSN 219-09-9999 on file", "219-09-9999", "ID"),
        ("GB", "NHS number 943 476 5919", "943 476 5919", "ID"),
        ("ES", "DNI 12345678Z", "12345678Z", "ID"),
        ("BR", "CPF 529.982.247-25", "529.982.247-25", "ID"),
        ("IN", "Aadhaar 2341 2341 2346", "2341 2341 2346", "ID"),
        ("CN", "身份证号11010519491231002X。", "11010519491231002X", "ID"),
        (None, "Write to ana.lopez@example.es today", "ana.lopez@example.es", "EMAIL"),
        (None, "Call +44 20 7946 0958 now", "+44 20 7946 0958", "PHONE"),
        (None, "Admitted on 12 March 2024.", "12 March 2024", "DATE"),
        (None, "Ingresó el 3 de abril de 2023.", "3 de abril de 2023", "DATE"),
        (None, "患者于2024年3月5日入院", "2024年3月5日", "DATE"),
        (None, "MRN: A-4471902", "A-4471902", "ID"),
        (None, "IBAN GB82 WEST 1234 5698 7654 32", "GB82 WEST 1234 5698 7654 32", "ID"),
    ],
)
def test_details_with_a_fixed_shape_are_found(country, text, value, label):
    assert (value, label) in found(text, country)


@pytest.mark.parametrize(
    "text",
    [
        "BP 120/80 mmHg, HR 72, temperature 37.2",
        "Metformin 500 mg twice daily for 7 days",
        "Take 1-0-1 after meals",
        "Total amount due: $1,250.00",
        "SpO2 98%, WBC 7.5, platelets 210",
    ],
)
def test_clinical_numbers_are_left_alone(text):
    assert found(text) == []


def test_a_wrong_check_digit_is_not_an_identity_number():
    assert found("CPF 529.982.247-26", "BR") == []


def test_stand_ins_are_consistent_and_keep_the_time_between_events():
    text = "John Smith admitted 01/03/2024, Smith discharged 08/03/2024, age 93"
    spans = [
        Span(0, 10, "NAME", 1),
        Span(20, 30, "DATE", 1),
        Span(32, 37, "NAME", 1),
        Span(49, 59, "DATE", 1),
        Span(65, 67, "AGE", 1),
    ]
    redactor = Redactor(b"seed", "GB")
    out = redactor.apply(text, spans, "surrogate")
    assert "Smith" not in out and "01/03/2024" not in out and "90+" in out
    name = redactor.stand_in("John Smith", "NAME")
    assert name.split()[1] == redactor.stand_in("Smith", "NAME")
    first, second = (redactor.stand_in(d, "DATE") for d in ("01/03/2024", "08/03/2024"))
    days = [int(d[:2]) + int(d[3:5]) * 31 + int(d[6:]) * 372 for d in (first, second)]
    assert first != "01/03/2024" and days[1] > days[0]
    assert Redactor(b"other", "GB").apply(text, spans, "surrogate") != out
    assert redactor.apply(text, spans[:1]).startswith("[NAME] admitted")
    assert redactor.apply(text, spans[:1], "mask").startswith("██████████ admitted")
