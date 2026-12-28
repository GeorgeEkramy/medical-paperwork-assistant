"""End-to-end and security checks against a running stack.

    PLAINCHART_ADMIN_PASSWORD=... python deploy/smoke_test.py http://localhost:8080

The last check uses up the sign-in rate limit, so wait a minute before running it again.
"""

import hashlib
import http.client
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8080"
PASSWORD = os.environ["PLAINCHART_ADMIN_PASSWORD"]
CSRF = {"X-Requested-With": "plainchart"}


def request(method: str, path: str, body=None, headers: dict | None = None, raw: bytes | None = None):
    data = raw if raw is not None else None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(  # noqa: S310 - the base URL is given by the operator
        BASE + path, data, {"Content-Type": "application/json", **(headers or {})}, method=method
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as response:  # noqa: S310
            return response.status, response.headers, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read()


def status_for_size(path: str, size: int, headers: dict) -> int:
    """Announce a body of this size: a server that refuses it answers without reading it.

    Some hosts take the whole body before they answer, so it is then really sent.
    """
    url = urllib.parse.urlsplit(BASE)
    kind = http.client.HTTPSConnection if url.scheme == "https" else http.client.HTTPConnection
    for body, patience in ((None, 20), (b"x" * size, 180)):
        connection = kind(url.netloc, timeout=patience)
        try:
            connection.putrequest("POST", path)
            for name, value in (headers | {"Content-Length": str(size)}).items():
                connection.putheader(name, value)
            connection.endheaders(body)
            return connection.getresponse().status
        except TimeoutError:
            if body:
                raise
        finally:
            connection.close()


def check(name: str, passed: bool) -> None:
    print(("ok    " if passed else "FAIL  ") + name)
    if not passed:
        sys.exit(1)


check("health check", request("GET", "/healthz")[0] == 200)

status, headers, page = request("GET", "/about")  # a client-side route
check("console is served, including deep links", status == 200 and b'id="root"' in page)


def first(pattern: str, path: str) -> str:
    """The first match in a page or script: the build gives its files new names every time."""
    found = re.search(pattern, request("GET", path)[2].decode()) if path else None
    return found[0] if found else ""


entry = first(r"/assets/index-[\w-]+\.js", "/")
lazy = first(r"Explain-[\w-]+\.js", entry)
kind = request("GET", f"/assets/{lazy}")[1].get("Content-Type", "") if lazy else ""
check("pages loaded on demand are served as scripts", "javascript" in kind)
check("content security policy", "script-src 'self'" in headers.get("Content-Security-Policy", ""))
check(
    "the page is isolated, so the model may use threads",
    headers["Cross-Origin-Embedder-Policy"] == "require-corp",
)
sniffing = headers["X-Content-Type-Options"]
check("no framing, no sniffing", headers["X-Frame-Options"] == "DENY" and sniffing == "nosniff")
check("server version is hidden", not any(c.isdigit() for c in headers.get("Server", "")))
check("metrics are not public", b"http_requests_total" not in request("GET", "/metrics")[2])

about = json.loads(request("GET", "/api/v1/model")[2])
check("the model is installed", set(about) == {"deid"} and "sha256" not in about["deid"])
status, _, body = request("GET", "/model/meta.json")
files = json.loads(body) if status == 200 else {}
check("the browser can fetch the model", "sha256" in files)
status, headers, body = request("GET", "/model/model.onnx")
digest = hashlib.sha256(body).hexdigest()
check("and it arrives unchanged", status == 200 and digest == files["sha256"]["model.onnx"])

status, headers, body = request("GET", "/sw.js")
fresh = headers.get("Cache-Control") == "no-cache" and b"__FILES__" not in body
check("the offline worker is built and checked on every visit", status == 200 and fresh)

check("saved documents need a session", request("GET", "/api/v1/documents")[0] == 401)
NOTE = "Patient John Smith, MRN 4471902, phone (555) 123-4567, john.smith@example.com. Seen for cough."
SECRETS = ("Smith", "4471902", "123-4567", "john.smith@example.com")
check(
    "hiding through the API needs a session", request("POST", "/api/v1/deidentify", {"text": NOTE})[0] == 401
)

credentials = {"username": "admin", "password": PASSWORD}
status, headers, body = request("POST", "/api/v1/auth/login", credentials)
check("sign in", status == 200)
cookie = headers.get("Set-Cookie", "").lower()
check(
    "refresh cookie is locked down", all(flag in cookie for flag in ("httponly", "secure", "samesite=strict"))
)
auth = {"Authorization": f"Bearer {json.loads(body)['access_token']}"}

status, headers, body = request("POST", "/api/v1/deidentify", {"text": NOTE, "country": "US"}, auth)
hidden = json.loads(body)
check("details are hidden", status == 200 and not any(s in hidden["text"] for s in SECRETS))
check("the rest of the note is kept", "Seen for cough" in hidden["text"])
check("nothing personal may be cached", headers.get("Cache-Control") == "no-store")
status, _, body = request("POST", "/api/v1/deidentify", {"text": "x" * 20_001}, auth)
check("too long a text is refused in words", status == 422 and "message" in json.loads(body))

patient = {"resourceType": "Patient", "name": [{"family": "Smith"}], "birthDate": "1956-02-03"}
status, _, body = request("POST", "/api/v1/fhir/$de-identify", patient, auth)
check("a FHIR record loses its names", status == 200 and b"Smith" not in body and b"1956-02" not in body)

status, _, body = request("POST", "/api/v1/auth/keys", {"name": "smoke", "password": PASSWORD}, auth)
check("a key for software is made", status == 201)
key = json.loads(body)
machine = {"Authorization": f"Bearer {key['key']}"}
check("the key may hide details", request("POST", "/api/v1/deidentify", {"text": NOTE}, machine)[0] == 200)
check("and nothing else", request("GET", "/api/v1/documents", headers=machine)[0] == 403)
check("the key is withdrawn", request("DELETE", f"/api/v1/auth/keys/{key['id']}", headers=auth)[0] == 204)
check("and stops working", request("POST", "/api/v1/deidentify", {"text": NOTE}, machine)[0] == 401)

document = {"title": "Smoke test", "kind": "note", "text": NOTE}
status, _, body = request("POST", "/api/v1/documents", document, auth)
check(
    "a text that still names someone is not saved unasked", status == 422 and "identifying" in body.decode()
)
status, _, body = request("POST", "/api/v1/documents", document | {"text": hidden["text"]}, auth)
if status == 422:  # a careful second look may still doubt a word of the replaced text
    status, _, body = request(
        "POST", "/api/v1/documents", document | {"text": hidden["text"], "confirmed": True}, auth
    )
check("a hidden text is saved", status == 201)
saved = json.loads(body)["id"]
for _ in range(10):  # spread requests over the replicas
    status = request("GET", f"/api/v1/documents/{saved}", headers=auth)[0]
    check("every replica reads the saved document", status == 200)
check("and it can be removed", request("DELETE", f"/api/v1/documents/{saved}", headers=auth)[0] == 204)

if json.loads(request("GET", "/api/v1/auth/options")[2])["signup"]:
    account = {"username": f"smoke-{secrets.token_hex(4)}", "password": secrets.token_urlsafe(18)}
    status, _, body = request("POST", "/api/v1/auth/register", account, CSRF)
    check("anyone can sign up", status == 201 and json.loads(body)["recovery_code"])
    mine = {"Authorization": f"Bearer {json.loads(body)['access_token']}"}
    theirs = json.loads(request("GET", "/api/v1/documents", headers=mine)[2])
    check("a new account sees nobody else's documents", theirs["total"] == 0)
    gone = request("POST", "/api/v1/auth/delete", {"password": account["password"]}, mine)[0]
    check("and can be deleted", gone == 204)

check("oversized body is refused", status_for_size("/api/v1/deidentify", 2_000_000, {}) == 413)

# A new forged address on every attempt must not reset the limit, on any replica.
attempts = [
    request(
        "POST",
        "/api/v1/auth/login",
        {"username": "admin", "password": "wrong-password"},
        {"X-Forwarded-For": f"203.0.113.{n}"},
    )[0]
    for n in range(12)
]
check("password guessing is rate limited", 429 in attempts)
print("all checks passed")
