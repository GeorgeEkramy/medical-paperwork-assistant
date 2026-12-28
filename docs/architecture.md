# Architecture

The rule the design follows: **text with patient details stays where it is**. The model runs in the browser; the
server is needed only to keep a text whose details are already hidden, and for hospital software that asks it to
do the hiding.

```mermaid
flowchart LR
    person([Patient or clinician]) --> web
    subgraph device[Their own device]
        web[React app] --> worker[Web Worker: model + rules]
        web --> ocr[Web Worker: reads photos and scans]
        web --> explain[explain papers, check bills]
    end
    web -->|hidden text only, if they save it| api
    hospital([Hospital software]) -->|text or FHIR, API key| api
    subgraph server[API replica, stateless]
        api[FastAPI] --> finder[same model + same rules]
    end
    api -->|kept documents, encrypted| db[(PostgreSQL)]
    api -->|rate-limit counters| redis[(Redis or the database)]
    train[training job] -->|model, vocabulary, checksums| server
    train -->|the same files| web
```

## Hiding one note in the browser

```mermaid
sequenceDiagram
    participant P as Page
    participant W as Web Worker
    participant S as Server
    P->>W: text, country, how careful
    W->>S: GET /model/... (first time only, then cached)
    W->>W: split into pieces, run the model window by window
    W->>W: add what exact rules find (national IDs, IBAN, phone, email)
    W-->>P: where the details are, and how sure
    P->>P: person switches marks on or off, adds missed words
    P->>P: replace with [KIND], bars or stand-ins
    Note over P,S: the text was never sent
    opt Save
        P->>S: POST /api/v1/documents (hidden text)
        S->>S: look once more, ask if something still identifies
        S->>S: encrypt and store
    end
```

## Code layout

```text
ml/plainchart_ml/    what the project knows
  tokenizer.py       text to pieces; decode.py pieces to marked spans
  rules.py           exact patterns and check digits (rules.json, countries.json)
  redact.py          the three ways of replacing (surrogates.json)
  data.py, synth.py  public data and generated medical text; fetch.py downloads it
  train.py           prune vocabulary, fine-tune, export, choose thresholds, measure
  model.py           serving
  parity.py          writes what Python finds, for the browser to be tested against
backend/app/         domain -> services -> infrastructure -> api, dependencies pointing inwards
frontend/src/lib/    deid/ (the same finder in TypeScript), explain/ (medicines, words, bills)
```

## Design decisions

- **One set of rules, two languages.** The tables are JSON read by Python and TypeScript, and a test runs the
  browser code against what Python finds in the same texts.
- **The vocabulary is cut to ten scripts**, and the model exported as 8-bit ONNX, so that it is small enough to
  download to a phone.
- **A model plus exact rules.** The model reads context; identity numbers with check digits are better checked
  by arithmetic. Either one marking a detail hides it.
- **The person decides.** Every mark is a switch, uncertain ones carry a question mark, and missed words can be
  added.
- **Stand-ins are consistent**: the same patient gets the same made-up name, and dates move by one amount, so
  that the time between events survives.
- **Explanations are written by hand, not generated.** A medicine or charge that is not in the lists is shown as
  unexplained. Nothing is invented.
- **Kept documents are encrypted** (Fernet), title and text together, and every query carries the owner.
- **Cross-origin isolation** (COOP and COEP headers) lets the model use several processor cores.
- **Replicas hold no state.** Sessions live in the database, limits in Redis or the database.

## What a real deployment would add

Validation on the hospital's own notes first. Then: single sign-on, a review queue with a second reader,
handwriting and layout-aware OCR, DICOM header and image de-identification, and the FHIR bulk-export operations in place of one bundle at a
time.
