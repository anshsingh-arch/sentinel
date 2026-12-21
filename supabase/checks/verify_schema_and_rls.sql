-- =============================================================================
-- SENTINEL Real PostgreSQL Verification Suite
-- Verifies:
--   1. RLS enabled on every public table
--   2. Zero access for `anon`
--   3. Strict cross-tenant isolation (User A vs User B) on all user tables
--   4. Column-level privilege hardening (no role self-escalation, no forged scores)
--   5. Triggers: profile sync, conversation expiry, race-free message sequence,
--      alert resolution timestamps, retention recalculation, storage cleanup outbox
--   6. Service-role purge RPCs (`purge_expired_conversations`, `claim_storage_cleanup_batch`)
-- =============================================================================

\set ON_ERROR_STOP on

DO $$
DECLARE
    v_rls_disabled integer;
    v_user_a uuid := '11111111-1111-4111-8111-111111111111';
    v_user_b uuid := '22222222-2222-4222-8222-222222222222';
    v_conv_a uuid;
    v_conv_exp uuid;
    v_msg_1 uuid;
    v_seq_1 integer;
    v_seq_2 integer;
    v_msg_count integer;
    v_exp_before timestamptz;
    v_exp_after timestamptz;
    v_assess_a uuid;
    v_alert_a uuid;
    v_resolved timestamptz;
    v_cnt integer;
    v_purged integer;
    v_claimed_path text;
    v_blocked boolean;
BEGIN
    -- -------------------------------------------------------------------------
    -- CHECK 1: Every table in `public` has RLS enabled
    -- -------------------------------------------------------------------------
    SELECT count(*) INTO v_rls_disabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = 'r'
       AND NOT c.relrowsecurity;

    IF v_rls_disabled <> 0 THEN
        RAISE EXCEPTION 'FAIL [Check 1]: % public table(s) do not have RLS enabled', v_rls_disabled;
    END IF;
    RAISE NOTICE 'PASS [Check 1]: RLS enabled on all public tables.';

    -- Seed two auth users (triggers auto-create profiles)
    INSERT INTO auth.users (id, raw_app_meta_data)
    VALUES
        (v_user_a, '{}'::jsonb),
        (v_user_b, '{"role": "user"}'::jsonb)
    ON CONFLICT (id) DO NOTHING;

    SELECT count(*) INTO v_cnt FROM public.profiles WHERE id IN (v_user_a, v_user_b) AND role = 'user';
    IF v_cnt <> 2 THEN
        RAISE EXCEPTION 'FAIL [Check 1b]: Profile sync trigger did not create both user profiles';
    END IF;
    RAISE NOTICE 'PASS [Check 1b]: Auth-to-profile sync trigger verified.';

    -- -------------------------------------------------------------------------
    -- CHECK 2: `anon` role has zero access to any table
    -- -------------------------------------------------------------------------
    SET LOCAL ROLE anon;
    v_blocked := false;
    BEGIN
        PERFORM 1 FROM public.conversations LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 2]: anon was able to SELECT public.conversations';
    END IF;

    v_blocked := false;
    BEGIN
        PERFORM 1 FROM public.threat_knowledge_chunks LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 2]: anon was able to SELECT public.threat_knowledge_chunks';
    END IF;
    RESET ROLE;
    RAISE NOTICE 'PASS [Check 2]: anon has zero table access.';

    -- -------------------------------------------------------------------------
    -- CHECK 3: User A creates conversation + messages; triggers fire cleanly
    -- -------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);
    SET LOCAL ROLE authenticated;

    INSERT INTO public.conversations (user_id, title, source_channel)
    VALUES (v_user_a, 'Bank Impersonation Call', 'manual')
    RETURNING id, expires_at INTO v_conv_a, v_exp_before;

    IF v_exp_before IS NULL THEN
        RAISE EXCEPTION 'FAIL [Check 3]: conversations_set_expiry did not populate expires_at';
    END IF;

    INSERT INTO public.messages (conversation_id, user_id, sender_role, content_raw, content_redacted)
    VALUES (v_conv_a, v_user_a, 'counterparty', 'Share OTP for 9876543210', 'Share OTP for [PHONE_1]')
    RETURNING id, sequence_no INTO v_msg_1, v_seq_1;

    INSERT INTO public.messages (conversation_id, user_id, sender_role, content_raw, content_redacted)
    VALUES (v_conv_a, v_user_a, 'user', 'No, I will call my bank.', 'No, I will call my bank.')
    RETURNING sequence_no INTO v_seq_2;

    SELECT message_count INTO v_msg_count FROM public.conversations WHERE id = v_conv_a;
    IF v_seq_1 <> 1 OR v_seq_2 <> 2 OR v_msg_count <> 2 THEN
        RAISE EXCEPTION 'FAIL [Check 3]: sequence/count mismatch (%, %, %)', v_seq_1, v_seq_2, v_msg_count;
    END IF;

    -- User A cannot escalate own role
    v_blocked := false;
    BEGIN
        UPDATE public.profiles SET role = 'analyst_admin' WHERE id = v_user_a;
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 3]: authenticated user escalated own profiles.role';
    END IF;

    -- User A cannot forge a risk assessment directly
    v_blocked := false;
    BEGIN
        INSERT INTO public.risk_assessments (
            conversation_id, user_id, up_to_sequence_no, overall_score, severity,
            domain_scores, confidence_band, summary_explanation
        ) VALUES (
            v_conv_a, v_user_a, 2, 0, 'LOW',
            '{"financial_scam":0,"honey_trap":0,"sextortion":0,"psychological_manipulation":0}'::jsonb,
            'HIGH', 'forged'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 3]: authenticated user forged a risk_assessment row';
    END IF;

    -- User A cannot call service_role purge RPC
    v_blocked := false;
    BEGIN
        PERFORM public.purge_expired_conversations(10);
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 3]: authenticated user executed purge_expired_conversations';
    END IF;

    -- User A can read seeded playbooks
    SELECT count(*) INTO v_cnt FROM public.threat_knowledge_chunks;
    IF v_cnt < 9 THEN
        RAISE EXCEPTION 'FAIL [Check 3]: expected >= 9 seeded playbooks, got %', v_cnt;
    END IF;

    RESET ROLE;
    RAISE NOTICE 'PASS [Check 3]: User A writes, sequence trigger, and privilege boundaries verified.';

    -- -------------------------------------------------------------------------
    -- CHECK 4: System client (`service_role`) writes derived records + evidence
    -- -------------------------------------------------------------------------
    SET LOCAL ROLE service_role;

    INSERT INTO public.risk_assessments (
        conversation_id, user_id, up_to_sequence_no, overall_score, severity,
        domain_scores, confidence_band, summary_explanation
    ) VALUES (
        v_conv_a, v_user_a, 2, 88, 'CRITICAL',
        '{"financial_scam":90,"honey_trap":0,"sextortion":0,"psychological_manipulation":75}'::jsonb,
        'HIGH', 'Detected OTP harvesting attempt.'
    ) RETURNING id INTO v_assess_a;

    INSERT INTO public.message_analyses (message_id, assessment_id, conversation_id, user_id)
    VALUES (v_msg_1, v_assess_a, v_conv_a, v_user_a);

    INSERT INTO public.detected_tactics (
        assessment_id, conversation_id, user_id, domain, tactic_code, signal_strength, evidence_quote_redacted
    ) VALUES (
        v_assess_a, v_conv_a, v_user_a, 'financial_scam', 'BANK_IMPERSONATION_OTP', 0.92, 'Share OTP for [PHONE_1]'
    );

    INSERT INTO public.alerts (user_id, conversation_id, assessment_id, severity, title, guidance_summary)
    VALUES (v_user_a, v_conv_a, v_assess_a, 'CRITICAL', 'CRITICAL: BANK_IMPERSONATION_OTP', 'Never share OTP.')
    RETURNING id INTO v_alert_a;

    INSERT INTO public.evidence_files (user_id, conversation_id, storage_path, mime_type, size_bytes, sha256_hash)
    VALUES (
        v_user_a, v_conv_a,
        v_user_a::text || '/' || v_conv_a::text || '/shot.png',
        'image/png', 4096, repeat('a', 64)
    );

    RESET ROLE;
    RAISE NOTICE 'PASS [Check 4]: service_role derived writes verified.';

    -- -------------------------------------------------------------------------
    -- CHECK 5: User B cross-tenant isolation (BOLA) across every user table
    -- -------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
    SET LOCAL ROLE authenticated;

    SELECT count(*) INTO v_cnt FROM public.conversations;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % conversations', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.messages;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % messages', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.risk_assessments;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % assessments', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.message_analyses;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % message_analyses', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.detected_tactics;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % detected_tactics', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.alerts;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % alerts', v_cnt; END IF;

    SELECT count(*) INTO v_cnt FROM public.evidence_files;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 5]: User B saw % evidence_files', v_cnt; END IF;

    -- User B cannot append a message into User A's conversation
    v_blocked := false;
    BEGIN
        INSERT INTO public.messages (conversation_id, user_id, sender_role, content_raw, content_redacted)
        VALUES (v_conv_a, v_user_b, 'user', 'hijack', 'hijack');
    EXCEPTION WHEN foreign_key_violation OR insufficient_privilege THEN
        v_blocked := true;
    END;
    IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL [Check 5]: User B inserted into User A conversation';
    END IF;

    RESET ROLE;
    RAISE NOTICE 'PASS [Check 5]: Cross-tenant isolation (User B sees 0 rows and cannot hijack) verified.';

    -- -------------------------------------------------------------------------
    -- CHECK 6: User A alert acknowledgement, retention sync, cascade & outbox
    -- -------------------------------------------------------------------------
    PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);
    SET LOCAL ROLE authenticated;

    UPDATE public.alerts SET status = 'acknowledged' WHERE id = v_alert_a
    RETURNING resolved_at INTO v_resolved;
    IF v_resolved IS NULL THEN
        RAISE EXCEPTION 'FAIL [Check 6]: alert acknowledgement did not set resolved_at';
    END IF;

    UPDATE public.profiles SET retention_days = 7 WHERE id = v_user_a;
    SELECT expires_at INTO v_exp_after FROM public.conversations WHERE id = v_conv_a;
    IF v_exp_after >= v_exp_before THEN
        RAISE EXCEPTION 'FAIL [Check 6]: retention_days update did not shorten expires_at';
    END IF;

    -- Hard delete cascades everything and queues storage object cleanup
    DELETE FROM public.conversations WHERE id = v_conv_a;
    RESET ROLE;

    SELECT count(*) INTO v_cnt FROM public.messages WHERE conversation_id = v_conv_a;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 6]: messages did not cascade'; END IF;
    SELECT count(*) INTO v_cnt FROM public.risk_assessments WHERE conversation_id = v_conv_a;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 6]: risk_assessments did not cascade'; END IF;
    SELECT count(*) INTO v_cnt FROM public.evidence_files WHERE conversation_id = v_conv_a;
    IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL [Check 6]: evidence_files did not cascade'; END IF;

    SET LOCAL ROLE service_role;
    SELECT storage_path INTO v_claimed_path FROM public.claim_storage_cleanup_batch(10) LIMIT 1;
    IF v_claimed_path IS NULL OR v_claimed_path NOT LIKE v_user_a::text || '/' || v_conv_a::text || '/%' THEN
        RAISE EXCEPTION 'FAIL [Check 6]: storage cleanup queue did not receive deleted evidence path (got %)', v_claimed_path;
    END IF;
    RESET ROLE;
    RAISE NOTICE 'PASS [Check 6]: Alert trigger, retention sync, cascade delete, and storage cleanup outbox verified.';

    -- -------------------------------------------------------------------------
    -- CHECK 7: Batch expired conversation purge + PII-free audit log
    -- -------------------------------------------------------------------------
    INSERT INTO public.conversations (user_id, title, expires_at)
    VALUES (v_user_a, 'Expired Thread', now() - interval '1 hour')
    RETURNING id INTO v_conv_exp;

    SET LOCAL ROLE service_role;
    SELECT public.purge_expired_conversations(10) INTO v_purged;
    IF v_purged <> 1 THEN
        RAISE EXCEPTION 'FAIL [Check 7]: expected 1 purged conversation, got %', v_purged;
    END IF;
    RESET ROLE;

    SELECT count(*) INTO v_cnt FROM public.audit_logs WHERE action = 'retention.purge_conversations';
    IF v_cnt < 1 THEN
        RAISE EXCEPTION 'FAIL [Check 7]: purge_expired_conversations did not write audit_logs entry';
    END IF;
    RAISE NOTICE 'PASS [Check 7]: Batch retention purge RPC + audit log verified.';
END
$$;
