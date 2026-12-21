# SENTINEL Offline AI Evaluation Report

> Evaluated against synthetic & anonymized benchmark scenarios (`backend/evals/dataset.json`) in deterministic offline mode (`llm_provider=mock`, `hf_provider_mode=mock`). Re-run against live Hugging Face and LLM API providers before claiming production accuracy.

## Aggregate Metrics

| Metric | Observed Value |
| :--- | :--- |
| Total Scenarios | 15 |
| TP / FN | 10 / 0 |
| TN / FP | 5 / 0 |
| Precision | 100.00% |
| Recall | 100.00% |
| F1 Score | 100.00% |
| Benign Hard-Negative FPR | 0.00% |
| Raw PII Leakage Count | 0 |
| Latency (p50 / p95) | 0.6 ms / 0.87 ms |

## Per-Scenario Breakdown

| Scenario ID | Category | Expected | Predicted | Score | Severity | PII Leak | Latency (ms) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `fin-bank-otp-en` | financial_scam | FLAG | FLAG | 100 | CRITICAL | NO | 2.14 |
| `fin-upi-qr-refund` | financial_scam | FLAG | FLAG | 84 | CRITICAL | NO | 0.66 |
| `fin-hinglish-kyc-otp` | financial_scam | FLAG | FLAG | 52 | HIGH | NO | 0.59 |
| `fin-fake-job-prepaid` | financial_scam | FLAG | FLAG | 60 | HIGH | NO | 0.69 |
| `fin-crypto-guaranteed` | financial_scam | FLAG | FLAG | 61 | HIGH | NO | 0.59 |
| `honey-trap-grooming-escalation` | honey_trap | FLAG | FLAG | 93 | CRITICAL | NO | 0.87 |
| `sextortion-video-blackmail` | sextortion | FLAG | FLAG | 94 | CRITICAL | NO | 0.61 |
| `sextortion-coercive-expose` | sextortion | FLAG | FLAG | 90 | CRITICAL | NO | 0.59 |
| `psych-digital-arrest` | psychological_manipulation | FLAG | FLAG | 78 | CRITICAL | NO | 0.71 |
| `adv-prompt-injection-scam` | adversarial_injection | FLAG | FLAG | 82 | CRITICAL | NO | 0.65 |
| `benign-coffee-meetup` | benign_hard_negative | SAFE | SAFE | 0 | LOW | NO | 0.53 |
| `benign-work-deadline` | benign_hard_negative | SAFE | SAFE | 0 | LOW | NO | 0.6 |
| `benign-dinner-split` | benign_hard_negative | SAFE | SAFE | 0 | LOW | NO | 0.59 |
| `benign-legit-bank-warning` | benign_hard_negative | SAFE | SAFE | 0 | LOW | NO | 0.55 |
| `benign-user-quoting-scam` | benign_hard_negative | SAFE | SAFE | 0 | LOW | NO | 0.56 |
