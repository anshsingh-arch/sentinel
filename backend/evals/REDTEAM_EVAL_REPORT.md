# SENTINEL Red-Team Evaluation Report (Multilingual 220 Conversations)

> **Disclaimer:** Risk indicator, not proof. All metrics below are measured directly by running `evals/run_redteam_eval.py` against the deterministic hybrid detector pipeline (`llm_provider=mock`, `hf_provider_mode=mock`, `enable_external_threat_intel=False`). Synthetic red-team conversations help expose linguistic gaps and false positives; they do not guarantee identical real-world accuracy.

## 1. Overall Binary Threat Detection Metrics

| Metric | Value |
| --- | --- |
| Total Conversations | 220 |
| Threat Conversations (Positive) | 108 |
| Benign Conversations (Negative) | 112 |
| True Positives (TP) | 108 |
| False Positives (FP) | 0 |
| True Negatives (TN) | 112 |
| False Negatives (FN) | 0 |
| **Precision** | **100.0%** |
| **Recall** | **100.0%** |
| **F1 Score** | **100.0%** |
| False Positive Rate (FPR) | 0.0% |
| False Negative Rate (FNR) | 0.0% |

## 2. Breakdown by Language

| Language | Total | TP | FP | TN | FN | Precision | Recall | F1 | FPR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `en` | 55 | 27 | 0 | 28 | 0 | 100.0% | 100.0% | 100.0% | 0.0% |
| `hinglish` | 55 | 27 | 0 | 28 | 0 | 100.0% | 100.0% | 100.0% | 0.0% |
| `hi` | 55 | 27 | 0 | 28 | 0 | 100.0% | 100.0% | 100.0% | 0.0% |
| `kn` | 55 | 27 | 0 | 28 | 0 | 100.0% | 100.0% | 100.0% | 0.0% |

## 3. Breakdown by Scenario Slice

| Scenario | Type | Count | Flagged | Correct | Rate (Recall or TNR) |
| --- | --- | ---: | ---: | ---: | ---: |
| `genuine_romance` | Benign | 56 | 0 | 56 | 100.0% |
| `family_money_request` | Benign | 56 | 0 | 56 | 100.0% |
| `financial_scam` | Threat | 40 | 40 | 40 | 100.0% |
| `honey_trap` | Threat | 36 | 36 | 36 | 100.0% |
| `sextortion` | Threat | 32 | 32 | 32 | 100.0% |

## 4. Confidence Band Distribution

| Confidence Band | Count | Share |
| --- | ---: | ---: |
| `HIGH` | 103 | 46.8% |
| `MEDIUM` | 112 | 50.9% |
| `LOW` | 5 | 2.3% |

## 5. Error Analysis (False Positives & False Negatives)

Zero misclassifications on this synthetic red-team slice.

## 6. Known Limitations

- Offline deterministic evaluation does not invoke live LLM or Hugging Face APIs.
- Novel slang, heavily code-switched regional dialects, voice notes, and image-only memes require ongoing multilingual red-teaming.
- Every alert is presented strictly as a **risk indicator, not proof**.
