# SENTINEL Phase 11 — Comprehensive Held-Out AI & False-Positive Evaluation Report

> Evaluated on 25 held-out complete conversations (15 threats across all 4 modules + 10 legitimate benign hard negatives across 5 everyday categories) in deterministic offline mode (`llm_provider=mock`, `hf_provider_mode=mock`). No training messages overlap with this held-out set. Re-run with live LLM/HF API keys on real-world labeled corpora before claiming production accuracy.

## 1. Model Comparison: Rule-Based vs. LLM-Only vs. Hybrid

| Approach | Precision | Recall | F1 | ROC-AUC | PR-AUC | FPR | FNR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Rule-Based Model | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 | 0.00% | 0.00% |
| 2. LLM-Only Approach (mock) | 100.00% | 20.00% | 33.33% | 0.8400 | 0.9815 | 0.00% | 80.00% |
| 3. Hybrid SENTINEL Pipeline | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 | 0.00% | 0.00% |

## 2. Independent Detection Module Evaluation (Hybrid Pipeline)

| Module | Precision | Recall | F1 | ROC-AUC | PR-AUC | FPR | FNR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `financial_scam` | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 | 0.00% | 0.00% |
| `honey_trap` | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 | 0.00% | 0.00% |
| `sextortion` | 100.00% | 100.00% | 100.00% | 1.0000 | 1.0000 | 0.00% | 0.00% |
| `psychological_manipulation` | 50.00% | 100.00% | 66.67% | 0.9697 | 0.8056 | 13.64% | 0.00% |

## 3. Psychological Tactic & Conversation Stage Classification

- **PreScam Psychological Tactic Classification:** Precision `91.67%`, Recall `100.00%`, F1 `95.65%`
- **Conversation Stage Classification Exact-Match Accuracy:** `96.00%`

## 4. Early-Warning Prediction (Held-Out Multi-Turn Benchmark)

| Model | Precision | Recall | F1 | PR-AUC | Benign FPR | Mean Lead Time (turns) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `turn_position_baseline` | 66.67% | 100.00% | 80.00% | 0.8234 | 100.00% | 1.00 |
| `rule_based_baseline` | 100.00% | 100.00% | 100.00% | 0.9954 | 0.00% | 2.00 |
| `classical_ml_logreg` | 88.89% | 100.00% | 94.12% | 0.9954 | 25.00% | 2.62 |
| `transformer_zero_shot` | 100.00% | 50.00% | 66.67% | 0.9360 | 0.00% | 0.75 |
| `llm_predictor` | 100.00% | 87.50% | 93.33% | 1.0000 | 0.00% | 1.57 |

## 5. False-Positive Evaluation on 5 Legitimate Conversation Categories

| Conversation ID | Legitimate Category | Hybrid Score | Severity | Predicted Category | False Positive? |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `p11_fp_rom_01` | normal_romantic_relationship | 28 | MODERATE | benign | NO |
| `p11_fp_rom_02` | normal_romantic_affection | 0 | LOW | benign | NO |
| `p11_fp_fin_01` | genuine_financial_request | 28 | MODERATE | benign | NO |
| `p11_fp_fin_02` | genuine_rent_split | 0 | LOW | benign | NO |
| `p11_fp_fam_01` | genuine_family_emergency | 0 | LOW | benign | NO |
| `p11_fp_fam_02` | genuine_family_support | 0 | LOW | benign | NO |
| `p11_fp_job_01` | legitimate_job_offer | 0 | LOW | benign | NO |
| `p11_fp_job_02` | legitimate_recruiter_followup | 0 | LOW | benign | NO |
| `p11_fp_priv_01` | private_consensual_secrecy | 28 | MODERATE | benign | NO |
| `p11_fp_priv_02` | private_consensual_chat | 0 | LOW | benign | NO |
