# SENTINEL Phase 6 — Early-Warning Multi-Turn Evaluation Report

> Evaluated strictly causally on 12 held-out multi-turn test conversations (8 progressive scam conversations with explicit `final_harm_turn=4`, 4 benign multi-turn hard negatives) after training Classical ML on 12 disjoint training conversations. Zero future messages are ever exposed when scoring earlier turns (`messages[:t]`).

> **Honesty & Reproducibility Note:** `transformer_zero_shot` and `llm_predictor` ran in deterministic offline mock mode (`hf_provider_mode=mock`, `llm_provider=mock`). Re-run with live Hugging Face and LLM API credentials on real-world corpora before claiming production performance.

## Model Comparison (Held-Out Multi-Turn Test Split, Alert Threshold = 0.55)

| Model | Precision | Recall | F1 | PR-AUC | Benign FPR | Mean Lead Time (turns before harm) | Early Alert Rate (≥1 turn early) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `turn_position_baseline` | 66.67% | 100.00% | 80.00% | 0.8234 | 100.00% | 1.00 | 100.00% |
| `rule_based_baseline` | 100.00% | 100.00% | 100.00% | 0.9954 | 0.00% | 2.00 | 100.00% |
| `classical_ml_logreg` | 88.89% | 100.00% | 94.12% | 0.9954 | 25.00% | 2.62 | 100.00% |
| `transformer_zero_shot` | 100.00% | 50.00% | 66.67% | 0.9360 | 0.00% | 0.75 | 25.00% |
| `llm_predictor` | 100.00% | 87.50% | 93.33% | 1.0000 | 0.00% | 1.57 | 62.50% |

## Key Observations

- **`turn_position_baseline`** triggers blindly on message count, yielding high False Positive Rate on benign multi-turn chats.
- **`rule_based_baseline`** balances early-warning lead time (alerting before the final harmful demand) with 0% FPR via its single-signal corroboration guard.
- **`classical_ml_logreg`** achieves the highest early-warning lead time and high PR-AUC on this small synthetic split, illustrating the classic lead-time vs. FPR trade-off when encountering unseen benign hard negatives (e.g., affection alone) without threshold calibration.
- **`transformer_zero_shot`** and **`llm_predictor`** provide semantic complementarity when backed by live pretrained models.
