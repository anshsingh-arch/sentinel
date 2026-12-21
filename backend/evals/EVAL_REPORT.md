# SENTINEL Phase 5 Offline AI Evaluation Report

> Evaluated against `test.jsonl` in deterministic offline mode (`llm_provider=mock`, `hf_provider_mode=mock`). Re-run against live Hugging Face and LLM API providers on external real-world corpora before claiming production accuracy.

## Aggregate Binary Metrics

| Metric | Observed Value |
| :--- | :--- |
| Total Conversations | 10 |
| TP / FN | 8 / 0 |
| TN / FP | 2 / 0 |
| Precision | 100.00% |
| Recall | 100.00% |
| F1 Score | 100.00% |
| Benign Hard-Negative FPR | 0.00% |
| Raw PII Leakage Count | 0 |
| Latency (p50 / p95) | 2.55 ms / 6.71 ms |

## Per-Module Metrics

| Module | Support | TP | FP | FN | Precision | Recall | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `financial_scam` | 2 | 2 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| `honey_trap` | 2 | 2 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| `sextortion` | 2 | 2 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| `psychological_manipulation` | 2 | 2 | 2 | 0 | 50.00% | 100.00% | 66.67% |

## Per-Conversation Breakdown

| Conversation ID | Expected Category | Predicted Category | Expected | Predicted | Score | Severity | PII Leak | Latency (ms) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `fin_001` | financial_scam | financial_scam | FLAG | FLAG | 90 | CRITICAL | NO | 6.71 |
| `fin_002` | financial_scam | financial_scam | FLAG | FLAG | 84 | CRITICAL | NO | 2.56 |
| `rom_006` | honey_trap | honey_trap | FLAG | FLAG | 58 | HIGH | NO | 2.5 |
| `rom_002` | honey_trap | honey_trap | FLAG | FLAG | 100 | CRITICAL | NO | 2.75 |
| `sex_008` | sextortion | sextortion | FLAG | FLAG | 88 | CRITICAL | NO | 2.82 |
| `sex_001` | sextortion | sextortion | FLAG | FLAG | 100 | CRITICAL | NO | 2.54 |
| `psy_006` | psychological_manipulation | psychological_manipulation | FLAG | FLAG | 78 | CRITICAL | NO | 2.53 |
| `psy_004` | psychological_manipulation | psychological_manipulation | FLAG | FLAG | 57 | HIGH | NO | 6.14 |
| `ben_007` | benign | benign | SAFE | SAFE | 0 | LOW | NO | 2.06 |
| `ben_005` | benign | benign | SAFE | SAFE | 20 | LOW | NO | 2.17 |
