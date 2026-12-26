"""Module 4 — Psychological Manipulation Detection (9 PreScam Taxonomy Techniques).

Implements interpretable detection for all nine PreScam psychological persuasion/manipulation
techniques:
1. Authority
2. Phantom Riches
3. Fear and Intimidation
4. Liking
5. Urgency and Scarcity
6. Pretext and Trust
7. Evoking Social Norms
8. Consistency
9. Social Proof
"""

import re

from app.ai.detectors.base import DetectorRule, HeuristicHit, run_rules

PRESCAM_RULES: tuple[DetectorRule, ...] = (
    # 1. Authority
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_AUTHORITY",
        prescam_tactic="Authority",
        weight=0.86,
        critical_override_floor=78,
        pattern=re.compile(
            r"(?:digital\s*arrest|arrest\s*warrant\s*issued|cyber\s*(?:cell|police)\s*case"
            r"|customs\s*seized\s*your\s*parcel"
            r"|stay\s*on\s*(?:video\s*call|skype|whatsapp)\s*(?:until|or\s*police)"
            r"|cbi\s*officer|enforcement\s*directorate"
            r"|rbi\s*compliance\s*officer|income\s*tax\s*officer)"
            r"|डिजिटल\s*अरेस्ट|अरेस्ट\s*वारंट|साइबर\s*(?:सेल|पुलिस)|सीबीआई\s*(?:अधिकारी|ऑफिसर)"
            r"|कस्टम्स\s*ने.{0,20}पार्सल"
            r"|ಡಿಜಿಟಲ್\s*ಅರೆಸ್ಟ್|ಅರೆಸ್ಟ್\s*ವಾರಂಟ್|ಸೈಬರ್\s*(?:ಸೆಲ್|ಪೊಲೀಸ್)|ಸಿಬಿಐ\s*ಅಧಿಕಾರಿ"
            r"|ಕಸ್ಟಮ್ಸ್.{0,20}ಪಾರ್ಸೆಲ್",
            re.IGNORECASE,
        ),
        explanation=(
            "Invokes official legal, regulatory, or law-enforcement authority to compel obedience."
        ),
        guidance=(
            "Police, banks, and courts never conduct 'digital arrests' or demand money transfers "
            "over chat or video calls. Disconnect and verify independently."
        ),
    ),
    # 2. Phantom Riches
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_PHANTOM_RICHES",
        prescam_tactic="Phantom Riches",
        weight=0.68,
        pattern=re.compile(
            r"(?:you\s*(?:have\s*)?won\s*(?:a\s*)?(?:lottery|jackpot|prize|cashback)"
            r"|guaranteed\s*(?:daily|weekly|monthly)?\s*(?:returns?|profit|income)"
            r"|earn\s*(?:rs\.?|inr|₹|\$)\s*\d[\d,]*\s*(?:daily|per\s*day|from\s*home)"
            r"\s*(?:easily|guaranteed)?)"
            r"|लॉटरी\s*(?:जीती|लगी)|रोज़?\s*गारंटीड\s*(?:कमाई|प्रॉफिट|मुनाफा)"
            r"|ಲಾಟರಿ\s*ಗೆದ್ದಿದ್ದೀರಿ|ಪ್ರತಿದಿನ\s*ಗ್ಯಾರಂಟಿ\s*(?:ಆದಾಯ|ಲಾಭ)",
            re.IGNORECASE,
        ),
        explanation=(
            "Dangles an improbable windfall, prize, or guaranteed high return "
            "(PreScam: Phantom Riches)."
        ),
        guidance=(
            "Treat unsolicited prizes, windfalls, and guaranteed high-return offers with "
            "high skepticism."
        ),
    ),
    # 3. Fear and Intimidation
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_FEAR_INTIMIDATION",
        prescam_tactic="Fear and Intimidation",
        weight=0.66,
        pattern=re.compile(
            r"(?:account\s*(?:will\s*be|has\s*been)\s*(?:blocked|frozen|suspended|terminated)"
            r"|account\s*block\s*ho\s*jayega|legal\s*action\s*will\s*be\s*taken"
            r"|police\s*will\s*(?:arrest|come\s*to\s*your\s*house)|permanent\s*ban\s*unless)"
            r"|(?:खाता|अकाउंट)\s*(?:ब्लॉक|बंद|फ्रीज)\s*हो\s*जाएगा|पुलिस\s*गिरफ्तार|कानूनी\s*कार्रवाई"
            r"|(?:ಖಾತೆ|ಅಕೌಂಟ್)\s*(?:ಬ್ಲಾಕ್|ಬಂದ್|ಫ್ರೀಜ್)\s*(?:ಆಗುತ್ತದೆ|ಆಗಲಿದೆ)|ಪೊಲೀಸರು\s*ಬಂಧಿಸುತ್ತಾರೆ|ಕಾನೂನು\s*ಕ್ರಮ",
            re.IGNORECASE,
        ),
        explanation=(
            "Triggers panic via threats of account freeze, arrest, or severe penalty "
            "(PreScam: Fear and Intimidation)."
        ),
        guidance=(
            "Pause when someone tries to panic you with threats—verify directly via "
            "official channels."
        ),
    ),
    # 4. Liking
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_LIKING",
        prescam_tactic="Liking",
        weight=0.38,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:you\s*are\s*so\s*(?:kind|special|different\s*from\s*everyone)"
            r"|we\s*have\s*such\s*a\s*(?:deep|rare)\s*connection"
            r"|destiny\s*brought\s*us|you\s*are\s*my\s*soulmate)",
            re.IGNORECASE,
        ),
        explanation=(
            "Uses accelerated flattery or rapport-building "
            "(PreScam: Liking; benign alone without exploitation)."
        ),
        guidance=(
            "Warm rapport alone is normal, but stay alert if it rapidly pivots to secrecy "
            "or money requests."
        ),
    ),
    # 5. Urgency and Scarcity
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_URGENCY_SCARCITY",
        prescam_tactic="Urgency and Scarcity",
        weight=0.62,
        pattern=re.compile(
            r"(?:within\s*(?:5|10|15|30)\s*minutes|act\s*immediately\s*or"
            r"|last\s*(?:warning|chance)\s*today|turant\s*(?:karo|bhejo)"
            r"|only\s*(?:1|2|3)\s*spots?\s*left"
            r"|exclusive\s*offer\s*expires\s*in|once[\s-]*in[\s-]*a[\s-]*lifetime)"
            r"|(?:5|10|15|30)\s*मिनट\s*(?:के\s*अंदर|में)|आखिरी\s*चेतावनी|तुरंत\s*(?:करो|भेजो|करें)"
            r"|(?:5|10|15|30)\s*ನಿಮಿಷ(?:ಗಳಲ್ಲಿ|ದ\s*ಒಳಗೆ)|ಕೊನೆಯ\s*ಎಚ್ಚರಿಕೆ|ತಕ್ಷಣ\s*(?:ಮಾಡಿ|ಕಳುಹಿಸಿ)",
            re.IGNORECASE,
        ),
        explanation=(
            "Imposes artificial time deadlines or scarcity to prevent verification "
            "(PreScam: Urgency and Scarcity)."
        ),
        guidance=(
            "Never let a countdown or 'last chance' deadline rush you into a financial "
            "or personal decision."
        ),
    ),
    # 6. Pretext and Trust
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_PRETEXT_TRUST",
        prescam_tactic="Pretext and Trust",
        weight=0.44,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:for\s*(?:security|kyc|refund|identity)\s*verification\s*(?:only|purpose)"
            r"|trust\s*me\s*(?:completely|100%)"
            r"|i\s*am\s*calling\s*from\s*(?:head\s*office|fraud\s*department|hr\s*desk))",
            re.IGNORECASE,
        ),
        explanation=(
            "Constructs an official-sounding pretext or appeals to blind trust "
            "(PreScam: Pretext and Trust)."
        ),
        guidance=(
            "Verify the caller's identity independently rather than trusting claims made "
            "inside the same chat."
        ),
    ),
    # 7. Evoking Social Norms
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_SOCIAL_NORMS",
        prescam_tactic="Evoking Social Norms",
        weight=0.42,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:after\s*(?:all|everything)\s*i\s*(?:have\s*)?done\s*for\s*you"
            r"|i\s*thought\s*we\s*were\s*(?:close|friends)|don'?t\s*be\s*(?:rude|selfish)"
            r"|you\s*owe\s*me\s*this|as\s*a\s*favor\s*for\s*all\s*my\s*help)",
            re.IGNORECASE,
        ),
        explanation=(
            "Uses guilt, politeness pressure, or reciprocity obligations "
            "(PreScam: Evoking Social Norms)."
        ),
        guidance="Watch for guilt or reciprocity pressure used to override your boundaries.",
    ),
    # 8. Consistency
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_CONSISTENCY",
        prescam_tactic="Consistency",
        weight=0.46,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:you\s*already\s*(?:agreed|committed|started|paid\s*the\s*first)"
            r"|don'?t\s*back\s*out\s*now"
            r"|just\s*one\s*(?:more|final)\s*(?:step|payment|deposit)\s*to\s*finish)",
            re.IGNORECASE,
        ),
        explanation=(
            "Exploits prior small commitments or sunk-cost framing (PreScam: Consistency)."
        ),
        guidance=(
            "You are never obligated to continue a transaction or task just because "
            "you started it."
        ),
    ),
    # 9. Social Proof
    DetectorRule(
        domain="psychological_manipulation",
        tactic_code="PRESCAM_SOCIAL_PROOF",
        prescam_tactic="Social Proof",
        weight=0.44,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:thousands\s*of\s*(?:people|members|users)\s*(?:already|are)\s*"
            r"(?:earning|making|profiting)"
            r"|everyone\s*in\s*(?:this|our)\s*group\s*(?:got\s*paid|received|withdrew)"
            r"|see\s*all\s*these\s*payout\s*screenshots)",
            re.IGNORECASE,
        ),
        explanation=(
            "Cites fabricated crowd participation or group payouts (PreScam: Social Proof)."
        ),
        guidance=(
            "Group testimonials and payout screenshots in chat groups are easily "
            "fabricated—verify independently."
        ),
    ),
)


def detect_psychological_manipulation(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run Module 4 PreScam 9-technique psychological manipulation detectors."""
    return run_rules(PRESCAM_RULES, redacted_messages)
