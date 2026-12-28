"""Hide identifying details in FHIR R4 resources: the structured fields and the free text."""

import base64
import binascii
import html
import re

from ..core.errors import InvalidInputError

SUPPORTED = ("Patient", "DocumentReference", "DiagnosticReport", "Composition", "Bundle")
TAGS = re.compile(r"<[^>]+>")
# Structured fields that name or locate a person (HIPAA Safe Harbor), by resource type.
DROP = {
    "Patient": ("identifier", "name", "telecom", "address", "photo", "contact", "text", "link"),
    "DocumentReference": ("identifier", "masterIdentifier", "text", "author", "authenticator"),
    "DiagnosticReport": ("identifier", "text", "performer", "resultsInterpreter"),
    "Composition": ("identifier", "text", "author", "attester"),
}
MOST_TEXT = 100_000


class FhirDeidentifier:
    def __init__(self, hide):
        """``hide(text) -> (new text, spans)``"""
        self._hide, self.hidden, self._read = hide, 0, 0

    def _text(self, text: str) -> str:
        self._read += len(text)
        if self._read > MOST_TEXT:
            raise InvalidInputError("This holds too much text for one request. Send it in smaller parts.")
        new, spans = self._hide(text)
        self.hidden += len(spans)
        return new

    def _attachment(self, attachment: dict) -> dict:
        kind = str(attachment.get("contentType", "text/plain")).lower()
        out = {"contentType": "text/plain"}
        if "data" not in attachment:
            return out  # a link to a file elsewhere cannot be checked, so it is removed
        if not kind.startswith("text/"):
            raise InvalidInputError(
                "Only text attachments can be read. Convert scans and PDF files to text first."
            )
        try:
            text = base64.b64decode(attachment["data"], validate=True).decode("utf-8")
        except (binascii.Error, ValueError, TypeError) as error:
            raise InvalidInputError("An attachment is not valid base64 text.") from error
        if "html" in kind:
            text = html.unescape(TAGS.sub(" ", text))
        out["data"] = base64.b64encode(self._text(text).encode("utf-8")).decode("ascii")
        return out

    def resource(self, resource: object, depth: int = 0) -> dict:
        kind = resource.get("resourceType") if isinstance(resource, dict) else None
        if kind not in SUPPORTED or depth > 1:
            raise InvalidInputError(
                "Send a Patient, DocumentReference, DiagnosticReport, Composition or Bundle."
            )
        if kind == "Bundle":
            entries = resource.get("entry", [])
            if not isinstance(entries, list) or len(entries) > 50:
                raise InvalidInputError("A bundle may hold up to 50 entries.")
            return {
                "resourceType": "Bundle",
                "type": "collection",
                "entry": [
                    {"resource": self.resource(e.get("resource"), depth + 1)}
                    for e in entries
                    if isinstance(e, dict)
                ],
            }
        out = {key: value for key, value in resource.items() if key not in DROP[kind]}
        out.pop("subject", None)
        out.pop("contained", None)
        out.pop("extension", None)
        if kind == "Patient":
            born = str(out.pop("birthDate", ""))[:4]
            if born.isdigit():
                out["birthDate"] = born
        for key in ("description", "conclusion", "title"):
            if isinstance(out.get(key), str):
                out[key] = self._text(out[key])
        for content in out.get("content", []) if kind == "DocumentReference" else []:
            content["attachment"] = self._attachment(content.get("attachment") or {})
        if kind == "DiagnosticReport" and "presentedForm" in out:
            out["presentedForm"] = [self._attachment(a) for a in out["presentedForm"]]
        if kind == "Composition":
            out["section"] = [
                {
                    "title": self._text(str(s.get("title", ""))),
                    "text": {
                        "status": "generated",
                        "div": html.escape(self._text(TAGS.sub(" ", str(s.get("text", {}).get("div", ""))))),
                    },
                }
                for s in out.get("section", [])
                if isinstance(s, dict)
            ]
        return out
