-- =============================================================================
-- SENTINEL migration 5/5: initial curated threat playbooks (RAG seed)
--
-- Idempotent upsert of 9 playbooks spanning all 4 SENTINEL detection domains
-- (English + Hinglish cues). Embeddings are populated by the backend ingestion
-- endpoint / worker once an embedding provider is configured.
--
-- Rollback: supabase/rollbacks/20261221000005_seed_playbooks.down.sql
-- =============================================================================

insert into public.threat_knowledge_chunks (domain, tactic_code, title, content, guidance, metadata, version)
values
(
    'financial_scam',
    'BANK_IMPERSONATION_OTP',
    'Bank / KYC Impersonation & OTP Harvesting',
    'Impersonator claims to be from a bank, RBI, or KYC desk warning that an account, card, or SIM will be blocked or frozen unless the victim shares an OTP, CVV, PIN, or installs a remote-access app (AnyDesk, TeamViewer, QuickSupport). Frequently uses Hindi/Hinglish phrases like "account block ho jayega" or "KYC update karo".',
    'Never share an OTP, PIN, or CVV with anyone. Banks never ask for remote screen-sharing apps. Hang up and call the official number printed on the back of your card.',
    '{"languages": ["en", "hinglish"], "severity_hint": "CRITICAL"}'::jsonb,
    'v1'
),
(
    'financial_scam',
    'UPI_COLLECT_QR_FRAUD',
    'UPI Collect Request & QR Code Refund Scam',
    'Scammer claims they are sending a refund, cashback, prize, or marketplace payment and instructs the victim to scan a QR code or approve a UPI collect request and enter their UPI PIN to "receive" funds.',
    'You NEVER need to enter a UPI PIN or scan a QR code to receive money. Entering a UPI PIN only debits your account. Decline the collect request immediately.',
    '{"languages": ["en", "hinglish"], "severity_hint": "CRITICAL"}'::jsonb,
    'v1'
),
(
    'financial_scam',
    'FAKE_JOB_TASK_SCAM',
    'Fake Employment & Prepaid Task Scam',
    'Unsolicited offer for high-paying remote work, liking videos, rating hotels, or reviewing products. Small initial payouts build trust before requiring "security deposits", "registration fees", or "prepaid VIP tasks" to unlock frozen earnings.',
    'Legitimate employers do not charge registration fees or require upfront deposits to release salary. Stop sending money and preserve chat and transaction IDs.',
    '{"languages": ["en", "hinglish"], "severity_hint": "HIGH"}'::jsonb,
    'v1'
),
(
    'financial_scam',
    'INVESTMENT_CRYPTO_FRAUD',
    'Guaranteed-Return Investment & Crypto Pig-Butchering',
    'Promises guaranteed daily/weekly returns via exclusive trading groups, crypto apps, or insider tips. Encourages depositing increasingly large sums while blocking withdrawals behind fabricated "tax" or "verification" fees.',
    'No legitimate investment guarantees risk-free high returns. Do not pay extra "unlock taxes" to withdraw funds; report the platform and bank/UPI accounts.',
    '{"languages": ["en", "hinglish"], "severity_hint": "HIGH"}'::jsonb,
    'v1'
),
(
    'honey_trap',
    'ACCELERATED_INTIMACY_GROOMING',
    'Love-Bombing & Accelerated Intimacy',
    'Unusually rapid expressions of deep affection, soulmate claims, or emotional dependency from a stranger met online, often paired with reluctance to meet in person or excuses about travel/military/overseas work.',
    'Slow down emotional and personal sharing with unverified online contacts. Reverse-image search profile photos and avoid sharing private personal or financial details.',
    '{"languages": ["en", "hinglish"], "severity_hint": "MODERATE"}'::jsonb,
    'v1'
),
(
    'honey_trap',
    'ISOLATION_PLATFORM_HOPPING',
    'Platform Hopping & Secrecy Isolation',
    'Pushes quickly to move conversation off moderated platforms to private encrypted messaging or video apps while discouraging the victim from telling friends or family about the relationship.',
    'Be cautious when a new contact insists on secrecy or immediately moves you to private video/chat apps. Keep trusted friends informed.',
    '{"languages": ["en", "hinglish"], "severity_hint": "MODERATE"}'::jsonb,
    'v1'
),
(
    'sextortion',
    'INTIMATE_MEDIA_BLACKMAIL',
    'Sextortion & Threat to Leak Private Material',
    'Perpetrator threatens to share intimate photos, recorded video calls, or fabricated explicit composites with family, workplace, or social media contacts unless money, gift cards, or UPI/crypto transfers are sent immediately.',
    'Do NOT pay—paying rarely stops blackmail and usually leads to further demands. Preserve screenshots of threats, usernames, and payment accounts, lock down social privacy settings, block the perpetrator, and report to cybercrime authorities.',
    '{"languages": ["en", "hinglish"], "severity_hint": "CRITICAL"}'::jsonb,
    'v1'
),
(
    'psychological_manipulation',
    'ARTIFICIAL_URGENCY_SCARCITY',
    'Artificial Urgency, Deadlines & Scarcity Pressure',
    'Creates intense time pressure ("within 10 minutes", "last chance today", "immediate legal action") to bypass critical thinking and force hasty compliance before the victim can verify facts.',
    'Pause immediately when someone demands instant action. Legitimate institutions allow time to verify claims through official channels.',
    '{"languages": ["en", "hinglish"], "severity_hint": "MODERATE"}'::jsonb,
    'v1'
),
(
    'psychological_manipulation',
    'AUTHORITY_FEAR_INTIMIDATION',
    'Authority Impersonation & Digital Arrest / Legal Fear',
    'Impersonates police, customs, cyber cell, tax officers, or court officials threatening arrest, parcel seizure, or criminal cases ("digital arrest") unless the victim stays on video call and transfers verification money.',
    'Police and courts never conduct "digital arrests" or demand money transfers over video calls or chat to clear a case. Disconnect immediately and verify with local authorities.',
    '{"languages": ["en", "hinglish"], "severity_hint": "CRITICAL"}'::jsonb,
    'v1'
)
on conflict (tactic_code, version) do update set
    title = excluded.title,
    content = excluded.content,
    guidance = excluded.guidance,
    metadata = excluded.metadata;
