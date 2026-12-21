# SENTINEL Dataset Preparation Pipeline

This directory contains the reproducible dataset taxonomy and conversation-level splitting pipeline for **Phase 5 — Hybrid AI Scam Detection Engine**.

## Annotation Taxonomy

Every labeled conversation is annotated with:
- **`primary_category`**: one of `financial_scam`, `honey_trap`, `sextortion`, `psychological_manipulation`, or `benign`.
- **`expected_flagged`**: boolean (`true` for threats, `false` for benign conversations and hard negatives).
- **`expected_prescam_tactics`**: list of applicable PreScam psychological persuasion techniques from the 9-technique taxonomy:
  1. `Authority`
  2. `Phantom Riches`
  3. `Fear and Intimidation`
  4. `Liking`
  5. `Urgency and Scarcity`
  6. `Pretext and Trust`
  7. `Evoking Social Norms`
  8. `Consistency`
  9. `Social Proof`

## Data Sources & Licensing Policy

| Source ID | License | Status | Notes |
| :--- | :--- | :--- | :--- |
| `sentinel_synthetic_v1` | MIT (project-authored) | Bundled | 40 curated multi-turn conversations covering all 4 modules, all 9 PreScam tactics, and benign hard negatives (affection alone, secrecy alone, single financial request alone). Zero real user PII. |
| `uci_sms_spam` | CC BY 4.0 | Public (verified) | Optional external augmentation for single-turn SMS ham/spam. |
| `enron_email_benign` | Public Domain | Public (verified) | Optional external augmentation for benign workplace urgency negatives. |
| `prescam_research_corpus` | Academic / Restricted | Access Required | **Not bundled and not assumed available.** Requires confirmed author permission before ingestion. |
| `romance_scam_research_corpus` | Academic / Restricted | Access Required | **Not bundled and not assumed available.** Requires ethics approval and confirmed license before ingestion. |

## Zero-Leakage Conversation Splitting

Splits are stratified by `primary_category` strictly at the **`conversation_id`** level (`60% train / 20% val / 20% test`, fixed `seed=42`). Messages from the same conversation never cross split boundaries.

### Regenerate Splits

```bash
cd backend
python -m datasets.prepare_dataset
```

Outputs are written to `backend/datasets/processed/`:
- `train.jsonl`
- `val.jsonl`
- `test.jsonl` (held-out evaluation split)
- `manifest.json` (category counts, source licenses, SHA-256 checksums)
