# PlainChart

**Hide patient details in medical text, and read discharge papers and bills in plain words. It all happens on
your own device.**

[![CI](https://github.com/GeorgeEkramy/medical-paperwork-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/GeorgeEkramy/medical-paperwork-assistant/actions/workflows/ci.yml)
[![Security](https://github.com/GeorgeEkramy/medical-paperwork-assistant/actions/workflows/security.yml/badge.svg)](https://github.com/GeorgeEkramy/medical-paperwork-assistant/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Try it: <https://plainchart-paperwork.vercel.app>**: hiding, explaining and checking a bill need no account,
and every page has a *Try an example* button.

> **Not a medical device and not a certified de-identification tool.** A research demonstration trained on
> made-up text. Read every result yourself before you share it or act on it.

![A walkthrough of PlainChart: the details in a made-up discharge note are found and hidden, the same paper is explained as medicines by time of day with a warning to ask about, a bill's repeated charge and wrong sum are listed with a letter to send, the measured figures are shown, and the explanation is read in Arabic in the dark theme](docs/demo.webp)

[The same in full quality (MP4, about a minute)](docs/demo.mp4). Recorded from the live site by
[`deploy/record_demo.py`](deploy/record_demo.py); record it again when the app changes.

![A discharge note with names, numbers and dates marked, beside the text that is safe to share](docs/screenshots/hide.png)

| The day's medicines | What changed since before | Checking a bill | In Arabic, on a phone |
|---|---|---|---|
| <img src="docs/screenshots/explain.png" alt="Medicines laid out by time of day, with warnings in plain words"> | <img src="docs/screenshots/changes.png" alt="A medicine marked as not on the new list and another as the same medicine under two names"> | <img src="docs/screenshots/bill.png" alt="A repeated charge and sums that do not add up, listed to question"> | <img src="docs/screenshots/phone.png" alt="The app in Arabic on a small screen" width="200"> |

## Contents

- [The problem](#the-problem)
- [Who it is for](#who-it-is-for)
- [What it does](#what-it-does)
- [How good is the finder](#how-good-is-the-finder)
- [How it works](#how-it-works)
- [The data](#the-data)
- [Run it](#run-it)
- [API](#api)
- [Security and privacy](#security-and-privacy)
- [Scale and cloud](#scale-and-cloud)
- [Languages, countries and accessibility](#languages-countries-and-accessibility)
- [Tests](#tests)
- [Limits](#limits)

## The problem

**A medical text is hard to share and hard to read.**

- A note sent for a second opinion, a complaint or a study carries a name, an ID number, a phone number and an
  address. Removing them by hand is slow, and one missed line is enough.
- After a hospital stay, people often do not know what changed. In a study of 377 patients aged 65 and over at
  one US hospital, patients had no understanding of **82% of stopped, 69% of dose-changed and 62% of new
  medicines** ([Ziaeian et al., 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3475816)).
- Bills repeat charges, add up wrongly and use words nobody explains.

The tools that help with the first usually ask you to upload the very text you are trying to protect. Here
**nothing is uploaded**: the model and the readers run inside the browser.

## Who it is for

| Person | What they get |
|---|---|
| Patient or family | The medicines as a day, what to watch for, what changed, and questions to ask |
| Anyone with a hospital bill | Repeated charges, wrong sums, what each item means, and a letter to send |
| Student, researcher or clinician | A note with names and numbers hidden, checked by eye before it is shared |
| Hospital software | The same hiding over a JSON or FHIR R4 endpoint |

## What it does

```mermaid
flowchart LR
    text["Typed, pasted,<br/>PDF or text file"] --> doc["The text"]
    photo["Photo or scan"] --> ocr["Read on the device<br/>(Tesseract)"] --> doc
    doc --> model["Finder: language model<br/>+ exact rules"]
    model --> check["You check: unhide,<br/>add, keep your word lists"]
    check --> share["Copy or download"]
    check --> save["Save: the server looks<br/>once more, then encrypts"]
    doc --> explain["Explain"]
    explain --> day["Medicines as a day,<br/>calendar file"]
    explain --> warn["Warnings, visits,<br/>risky combinations"]
    explain --> diff["What changed since<br/>your old list"]
    doc --> bill["Bill: repeats, wrong sums,<br/>a letter"]
```

**Hide patient details**

- Finds names, dates, ages, phone numbers, e-mail and web addresses, ID numbers, street addresses, cities and
  organisations.
- Replaces each with its kind (`[NAME]`), a black bar or a made-up stand-in that stays the same through the
  text. Dates move by one secret amount, so the gaps between them stay true.
- Less certain marks carry a `?`. Press a mark to show that detail after all, or add one that was missed.
- Word lists to always hide (your hospital's name) or never hide (a disease named after a person).
- Up to 20 files at once. Opens PDFs, text files, photos and scans.

**Explain my papers**

- Reads medicine lines in ten languages: how much, how often, with food or not, for how long. 125 common
  medicines and their brand names are described in plain words. A line it cannot read is shown, never guessed.
- A day plan, a calendar file for the reminders, and *read aloud*.
- Lines that say when to get help, visits to arrange, hard words explained, questions for the next visit.
- A short list of well known risks: two medicines of one kind, too much paracetamol, blood thinners with
  anti-inflammatories.
- **What changed**: paste what you took before to see what is new, what has another dose, what is not on the
  new list, and one medicine written under two names.

**Check a bill**

- Repeated charges, lines whose quantity and price do not give the amount, and a total that does not add up.
- What each kind of charge usually means, the reason a claim was refused, and a letter you can edit, with an
  optional request for help with paying.

## How good is the finder

Measured on 5,312 documents the model never saw. *Details hidden* is the share of the letters
and digits that identify someone which ended up hidden.

| Setting | Details hidden (recall) | Hidden text that was a detail (precision) | Documents with everything hidden |
|---|---|---|---|
| Very careful | **98.4%** | 97.0% | 88.8% |
| Balanced | 97.7% | 97.5% | 85.0% |

On 1,000 clinical notes from a source that took **no part in training**
([synthetic Taiwan notes](data/README.md)): 95.1% of details hidden, precision
84.6%, with the very careful setting.

![Recall and precision for each of the ten languages](docs/figures/languages.png)

| Rules, model and both | Hiding more against hiding too much |
|---|---|
| ![Exact rules alone, the model alone, and both](docs/figures/ablation.png) | ![Precision against recall as the threshold moves](docs/figures/tradeoff.png) |

On these test documents the model does nearly all the work: exact rules add next to nothing on top of it. They
stay as a safety net for fixed formats such as national ID numbers.

<details>
<summary>By kind of detail and by source of text</summary>

![Share of each kind of detail that was hidden](docs/figures/kinds.png)
![Results by source of text](docs/figures/sources.png)

</details>

Read these plainly:

- **On the outside notes, only 55% had everything hidden.** Text unlike the training text is where it fails.
- Weakest languages: **Portuguese** (65% of documents fully hidden) and **Arabic** (81%). Hindi hides too much
  (precision 79%).
- **11.2% of documents still had something left** with the very careful setting. A person must
  read every text before sharing it.
- All the text is **synthetic**. Real hospital notes need approved access and none were used; expect worse on
  real ones.
- There is no free public data for Hindi or Russian, so those two learnt mostly from sentences written for
  this project, and their scores flatter them.

Full detail: [model card](docs/model-card.md) · [notebooks](notebooks/).

## How it works

- A small multilingual language model
  ([paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2),
  Apache-2.0) learns to label every piece of text. Its vocabulary is cut from 250,000 pieces to 46,000 and its
  weights to 8 bits, giving a **42 MB** file a browser can hold.
- The public datasets label different kinds of detail. Where a source does not label a kind, the model is not
  punished for either answer.
- Exact rules add what has a fixed shape, with check digits where a country defines them.
- The same steps are written twice, in Python for the server and TypeScript for the browser. A test feeds both
  the same texts and fails if they differ.
- A model file is loaded only if its checksum matches the one training wrote.

## The data

| Source | Licence | Used for |
|---|---|---|
| [ai4privacy OpenPII 1.5M](https://huggingface.co/datasets/ai4privacy/pii-masking-openpii-1.5m) | CC BY 4.0 | Seven languages |
| [NVIDIA Nemotron-PII](https://huggingface.co/datasets/nvidia/Nemotron-PII) | CC BY 4.0 | English business documents |
| [PII Shield](https://huggingface.co/datasets/auren-research/pii-shield) | CC BY 4.0 | Arabic |
| Medical sentences generated here | MIT | All ten languages, most of Hindi and Russian |
| [Taiwan synthetic clinical notes](https://github.com/fireman333/tw-synthetic-clinical-notes-phi) | CC BY 4.0 | Testing only |

![Training documents by language, public and generated](docs/figures/data.png)

A popular 500,000-row dataset was left out: its licence reaches the models trained on it.
See [data/README.md](data/README.md).

## Run it

With Docker (three API replicas behind nginx, PostgreSQL, Redis):

```bash
cp .env.example .env   # fill in the three secrets: openssl rand -hex 32
docker compose up --build
# http://localhost:8080
```

For development:

```bash
pip install -e ".[dev]"
uvicorn --factory app.main:create_app --reload   # API on :8000
cd frontend && npm ci && npm run dev             # web app on :5173
```

Train the model again. A small graphics card is enough (about 40 minutes on a 2 GB NVIDIA MX550; install
[PyTorch's CUDA build](https://pytorch.org/get-started/locally/) first). Without one it takes about six hours on
eight CPU threads:

```bash
pip install -e ".[train,notebooks]"
python -m plainchart_ml.fetch --raw data/raw
python -m plainchart_ml.train --raw data/raw
python -m plainchart_ml.parity
python -m plainchart_ml.figures --raw data/raw
```

## API

| Method and path | Sign-in | What |
|---|---|---|
| `POST /api/v1/deidentify` | session or API key | One text in, hidden text and spans out |
| `POST /api/v1/deidentify/batch` | session or API key | Up to 20 texts |
| `POST /api/v1/fhir/$de-identify` | session or API key | A FHIR R4 resource or Bundle, returned with details hidden |
| `/api/v1/documents` | session | Save, list, open and delete |
| `GET /api/v1/model` | none | Measured results |

```bash
curl -s http://localhost:8080/api/v1/deidentify \
  -H "Authorization: Bearer $PLAINCHART_KEY" -H 'Content-Type: application/json' \
  -d '{"text": "Seen Mr John Smith, MRN 4471902, on 03/04/2026.", "country": "US", "style": "label"}'
```

Make a key on the *Hospital API* page. A key can only hide details; it cannot read anything saved. The FHIR
endpoint shows the shape of a hospital integration. It is a mock, not certified.

## Security and privacy

- On the web pages, **the text stays in the browser**. It is sent only if you save it, and then only the
  version with details hidden.
- The API **stores and logs no request body**.
- Before saving, the server runs the finder again and asks if it still sees something.
- Saved documents are **encrypted at rest**; each account sees only its own, administrators included.
- Argon2id passwords, rotating refresh tokens in `HttpOnly` cookies, optional two-step sign-in (TOTP),
  recovery codes, account deletion, hashed API keys, audit log.
- Rate limits per address and per user, counted across instances (in Redis, or in the database where there is
  none); size limits; a strict Content-Security-Policy; nothing loaded from other sites.
- CI runs CodeQL, Bandit, `pip-audit`, `npm audit`, gitleaks, Trivy, Checkov and an OWASP ZAP scan.

[Threat model](docs/security/threat-model.md) · [Review checklist](docs/security/code-review-checklist.md) ·
[Report a vulnerability](SECURITY.md)

## Scale and cloud

```mermaid
flowchart LR
    person([Person]) --> browser["Browser:<br/>app, model, readers"]
    hospital([Hospital system]) -->|JSON or FHIR R4| api
    browser -->|sign in, save| api
    subgraph server["API replica, stateless"]
        api["FastAPI"] --> model["the same model<br/>(ONNX Runtime)"]
    end
    api -->|documents, encrypted| db[(PostgreSQL)]
    api -->|rate-limit counters| redis[(Redis)]
```

Because people's own devices do the reading, the server's work grows with saved documents and API use, not
with visitors. The API holds no state, so it scales by adding replicas; CI kills one during a run and checks
that the site stays up. A [load test](loadtest/) runs with the
[load-test workflow](.github/workflows/load-test.yml).

Terraform for [AWS](infra/aws) (ECS Fargate, ALB, WAF, RDS, ElastiCache), [Azure](infra/azure) (Container
Apps, Front Door, PostgreSQL) and [GCP](infra/gcp) (Cloud Run, Cloud Armor, Cloud SQL), each checked by
`terraform test` against mocked providers. See [infra/README.md](infra/README.md).

## Languages, countries and accessibility

English, العربية, Deutsch, Español, Français, हिन्दी, Italiano, Português, Русский, 中文, with right-to-left
layout for Arabic. Photos are read in the same ten languages.

The **country** setting changes two things: how dates are read (day or month first), and, for 28 countries
including Egypt, the shape of national ID and phone numbers.

Audited against the WCAG 2.2 A, AA and AAA rules that a machine can check, down to a 320 px screen, in light
and dark themes. That does not replace testing with a screen reader by a person. After the first visit the
site also works with no connection.

## Tests

```bash
ruff check . && ruff format --check .
PYTHONPATH=backend:ml pytest
cd frontend && npx tsc --noEmit && npx eslint . && npx vitest run
python deploy/smoke_test.py http://localhost:8080      # a running site, over HTTP
python deploy/a11y_audit.py http://localhost:8080 frontend/node_modules/axe-core/axe.min.js
python deploy/record_demo.py   # record the README's video from the live site
```

## Limits

- Learnt from made-up text. Not validated on real hospital notes.
- Details that identify without naming (a rare job, an unusual event) are not found. Removing names and
  numbers does not by itself make a text anonymous under any law.
- It cannot read handwriting, and reading a photo can change a letter or a number.
- The medicine reader and the list of risks are short. Finding nothing does not mean a combination is safe.
- The bill check finds arithmetic and repeats. It does not know whether a price is fair.
- English is the best covered language for hard words; medicine lines and bills are read in all ten.

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [MIT licence](LICENSE)
