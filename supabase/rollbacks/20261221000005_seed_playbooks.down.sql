-- =============================================================================
-- ROLLBACK of 20261221000005_seed_playbooks.sql
--
-- Removes only the v1 seeded tactic codes introduced by migration 5.
-- =============================================================================

delete from public.threat_knowledge_chunks
 where version = 'v1'
   and tactic_code in (
       'BANK_IMPERSONATION_OTP',
       'UPI_COLLECT_QR_FRAUD',
       'FAKE_JOB_TASK_SCAM',
       'INVESTMENT_CRYPTO_FRAUD',
       'ACCELERATED_INTIMACY_GROOMING',
       'ISOLATION_PLATFORM_HOPPING',
       'INTIMATE_MEDIA_BLACKMAIL',
       'ARTIFICIAL_URGENCY_SCARCITY',
       'AUTHORITY_FEAR_INTIMIDATION'
   );
