# Threat model

## What is protected

| Asset | Harm if lost |
|---|---|
| Text with patient details | Somebody's health and identity are disclosed |
| Kept documents (details hidden, but still medical) | The same, if a detail was missed |
| Accounts, sessions and API keys | An attacker reads another account's documents |
| Model files and rules | Details stop being found, without anybody noticing |

Text hidden in the browser is never sent. Text sent to the API is held in memory, not stored and not logged:
request bodies never reach the logs.

## Trust boundaries

```mermaid
flowchart LR
    subgraph device[the person's device]
        text[text with details] --> model[model in a worker]
    end
    model ==>|hidden text only, on request| proxy[proxy]
    hospital([hospital software]) ==>|TLS, API key| proxy
    subgraph private[private network]
        proxy --> api[API]
        api --> data[(database, cache)]
    end
    registry([build pipeline]) ==>|images and model| api
```

The database and cache are on an internal network. The API publishes no port; only the proxy does.

## The risk that matters most

**A detail that is not found.** No setting and no model finds everything. Defences: the careful setting is the
default, exact rules work beside the model, uncertain marks are flagged, the page says to read the whole text,
the server looks again before it saves, and measured recall is published with where it fails. A person must
still read every text before sharing it.

## Threats and defences

| Threat | Defence | Test |
|---|---|---|
| SQL injection | SQLAlchemy bound parameters only; typed, bounded input | `test_sql_injection_in_login` |
| Cross-site scripting | React renders text only; strict Content-Security-Policy without `unsafe-eval` or inline script | `test_security_headers`, `test_pages_and_deep_links_come_with_the_page_policy` |
| Cross-site request forgery | Bearer tokens; the refresh cookie is `SameSite=Strict` and needs a custom header | `test_refresh_needs_the_csrf_header`, `test_refresh_cookie_flags` |
| A crafted PDF or picture | Read in the browser by a worker; only its text is taken; size and page limits; no `eval` allowed by the page policy | code review, `npm audit` |
| A pasted text that writes into the calendar file | Every value is escaped, line breaks included | `lets no line of the paper add a line to the calendar file` (web) |
| Forged or altered tokens | Fixed algorithm, issuer, audience and expiry checked | `test_forged_tokens_are_rejected` |
| Stolen refresh token | Single use, stored hashed; reuse ends every session | `test_reusing_a_refresh_token_ends_every_session` |
| Password guessing | Argon2id; limits per address and account; identical errors | `test_login_is_rate_limited`, `test_unknown_user_and_wrong_password_look_the_same` |
| Stolen password | Optional authenticator code (TOTP), each used once; secret encrypted at rest | `test_sign_in_asks_for_a_code_and_takes_each_once`, `test_the_secret_is_encrypted_at_rest_and_the_demo_cannot_use_it` |
| Leaked API key | Can only hide details, never read documents; stored as a keyed hash; deletable at once | `test_a_key_is_shown_once_and_cannot_manage_the_account`, `test_an_api_key_can_hide_details_but_not_read_documents` |
| Reading another account's documents, administrators included | Every query is filtered by owner on the server | `test_each_account_sees_only_its_own_documents_administrators_included` |
| A stolen database | Title and text are encrypted at rest | `test_documents_are_not_readable_in_the_database` |
| Privilege escalation | Role checked on the server; unknown fields refused | `test_analyst_cannot_use_admin_routes`, `test_mass_assignment_is_rejected` |
| Floods and huge requests | Proxy and per-user limits; 1 MB body cap, checked again after unpacking; text and bundle limits | `test_oversized_bodies_are_refused`, `test_a_small_body_that_unpacks_to_a_huge_one_is_refused`, `test_sign_ups_are_rate_limited` |
| Tampered model file | ONNX and JSON only, SHA-256 checked at start, no upload route | `test_a_changed_model_file_is_refused` |
| Path traversal | Static files are served only from inside the web folder | `test_nothing_outside_the_web_folder_or_internal_is_served` |
| Information leaks | Errors never repeat the input or show a stack trace; `/metrics` private; docs off in production | `test_validation_problems_are_sentences_that_never_repeat_the_input`, end-to-end checks |
| Server-side request forgery | The server fetches no user-supplied address; FHIR attachments given as links are removed | code review |
| Vulnerable or malicious dependencies | Audits, CodeQL, Bandit, Trivy, ZAP; actions, images, model and data pinned by hash; secret scanning | CI |
| Container escape and lateral movement | Non-root, read-only filesystem, no capabilities, no new privileges | CI container checks |
| Repudiation | Audit log of sign-ins, account changes and saved or deleted documents | `test_security_events_are_audited` |

## Accepted risks and gaps

| Risk | Why accepted | Before real use |
|---|---|---|
| Missed identifiers | No method is complete | Validate on your own notes; keep a human reader |
| Details that identify without naming (a rare job, a news event) | Out of reach of this method | Expert determination under HIPAA, or the local equivalent |
| The checksum sits beside the model file | Detects corruption and partial tampering, not an attacker who can rewrite both | Sign the files and verify the signature |
| The browser does not verify the model's checksum | It gets the model and the page from the same origin over TLS | Verify in the worker if the files move to a CDN |
| No single sign-on | Out of scope for a reference project | Use the organisation's identity provider |
| An access token stays valid until it expires (15 minutes) | No session lookup on each request | Add a revocation list |
| The kind and date of a kept document are not encrypted | Needed to list them | Use database encryption as well |
| Not certified, no data protection assessment, no independent penetration test | A reference project | All three, before any real patient use |
