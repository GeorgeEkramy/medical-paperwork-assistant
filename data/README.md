# Data

Nothing here is committed. All text is **synthetic**: real hospital notes need approved access, and none were used.

```bash
python -m plainchart_ml.fetch --raw data/raw   # downloads the files below, at pinned versions
python -m plainchart_ml.train --raw data/raw
```

| Folder | Source | Licence | What is taken | Used for |
|---|---|---|---|---|
| `openpii1m5/` | [ai4privacy/pii-masking-openpii-1.5m](https://huggingface.co/datasets/ai4privacy/pii-masking-openpii-1.5m), © Ai Suisse SA | CC BY 4.0 | Two byte ranges, about 310 MB of 4.3 GB | en, de, es, fr, it, pt, zh |
| `nemotron/` | [nvidia/Nemotron-PII](https://huggingface.co/datasets/nvidia/Nemotron-PII) | CC BY 4.0 | All | en |
| `piishield/` | [auren-research/pii-shield](https://huggingface.co/datasets/auren-research/pii-shield) | CC BY 4.0 | First 40,000 Arabic rows | ar |
| `tw-notes/` | [fireman333/tw-synthetic-clinical-notes-phi](https://github.com/fireman333/tw-synthetic-clinical-notes-phi) | CC BY 4.0 | All | zh, **test only**: an outside check, never trained on |

Hindi and Russian have no freely licensed public set of this kind. Their text, and the medical sentences in all ten
languages, come from [`ml/plainchart_ml/synth.py`](../ml/plainchart_ml/synth.py), with a different set of sentence
patterns for testing than for training.

## Left out on purpose

- **ai4privacy/open-pii-masking-500k**: has Hindi, but its card puts the data and models made from it under the
  Llama Community License, which this project does not take on.
- **MIMIC and i2b2 notes**: real, and the best test of all, but they need personal credentialing and may not be
  sent to online services. Measuring on them is the next step for anyone who has access.
