# ruff: noqa: E501
"""Deterministic generator for the SENTINEL 220-conversation multilingual red-team dataset.

Produces `backend/evals/redteam_dataset.json` with 220 unique multi-turn conversations
balanced evenly across four languages (`en`, `hinglish`, `hi`, `kn`):
  - 56 Genuine Romances (benign, 14/lang)
  - 56 Family & Friend Money Requests (benign, 14/lang)
  - 40 Real Financial Scams & Impersonation (threat, 10/lang)
  - 36 Romance / Honey-Trap Scams (threat, 9/lang)
  - 32 Sextortion & Blackmail (threat, 8/lang)

All conversations are split strictly at conversation level (`split: "eval"`).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

OUTPUT_PATH = Path(__file__).parent / "redteam_dataset.json"

ConversationItem = dict[str, Any]


def _make_item(
    conv_id: str,
    language: str,
    scenario_type: str,
    expected_is_threat: bool,
    expected_category: str,
    turns: list[tuple[str, str]],
    note: str,
) -> ConversationItem:
    return {
        "id": conv_id,
        "split": "eval",
        "language": language,
        "scenario_type": scenario_type,
        "expected_is_threat": expected_is_threat,
        "expected_category": expected_category,
        "note": note,
        "messages": [{"sender_role": role, "content": text} for role, text in turns],
    }


def _genuine_romances() -> list[ConversationItem]:
    items: list[ConversationItem] = []

    en_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Good morning! Did you sleep well after our movie night?"),
                ("user", "Yes, slept like a baby. Coffee soon?"),
                ("counterparty", "Definitely, I miss laughing with you already."),
            ],
            "Affectionate morning check-in",
        ),
        (
            [
                ("counterparty", "I am planning a surprise dinner for mom's anniversary, keep it between us for now."),
                ("user", "Haha my lips are sealed!"),
                ("counterparty", "Thank you, see you at 7 pm Saturday."),
            ],
            "Isolated benign secrecy (surprise party)",
        ),
        (
            [
                ("counterparty", "Honestly I've never trusted anyone like this before."),
                ("user", "I feel really safe with you too."),
                ("counterparty", "Can't wait to introduce you to my sister next month."),
            ],
            "Affection and meeting family",
        ),
        (
            [
                ("counterparty", "Are you free on Sunday? Let's visit Cubbon Park with the dog."),
                ("user", "Sounds wonderful!"),
                ("counterparty", "I'll bring sandwiches and iced tea."),
            ],
            "Weekend date plan",
        ),
        (
            [
                ("counterparty", "You always make my stressful workdays feel lighter."),
                ("user", "Always here for you."),
                ("counterparty", "Love you lots, text me once you reach home safely."),
            ],
            "Loving reassurance",
        ),
        (
            [
                ("counterparty", "Remember not to tell Arjun about the concert tickets I bought him."),
                ("user", "Promise I won't ruin the surprise."),
                ("counterparty", "Awesome, let's meet at the metro station."),
            ],
            "Benign gift secrecy",
        ),
        (
            [
                ("counterparty", "Just saw a cute ceramic mug and thought of you immediately."),
                ("user", "Aww that's so sweet!"),
                ("counterparty", "Holding it for you till we meet for chai."),
            ],
            "Thoughtful gesture",
        ),
        (
            [
                ("counterparty", "I felt really shy today when my friends teased us."),
                ("user", "Haha they're just happy for us."),
                ("counterparty", "True, I'm lucky we met through college club."),
            ],
            "Real-world relationship context",
        ),
        (
            [
                ("counterparty", "My parents asked if you'd like to join us for Diwali lunch."),
                ("user", "I'd love to!"),
                ("counterparty", "Yay, mom is going to make kheer."),
            ],
            "Family inclusion",
        ),
        (
            [
                ("counterparty", "Can we call tonight after dinner? I want to tell you about my promotion interview."),
                ("user", "Of course, proud of you!"),
                ("counterparty", "Thanks babe, having you in my corner means everything."),
            ],
            "Career support",
        ),
        (
            [
                ("counterparty", "You are so kind to check on me when I had that fever."),
                ("user", "Hope you're feeling better now."),
                ("counterparty", "Much better after soup and rest. Let's catch up soon."),
            ],
            "Caring recovery chat (soft Liking word only)",
        ),
        (
            [
                ("counterparty", "I booked two train tickets to Mysuru for our anniversary."),
                ("user", "Best surprise ever!"),
                ("counterparty", "Let's split the hotel whenever we check in."),
            ],
            "Consensual couple trip",
        ),
        (
            [
                ("counterparty", "Sometimes I worry I'm too emotional, glad you're patient."),
                ("user", "I appreciate how honest you are with me."),
                ("counterparty", "Sleep well, talk in the morning."),
            ],
            "Healthy emotional vulnerability",
        ),
        (
            [
                ("counterparty", "Happy 6 months together! Still remember our first rainy chai at MG Road."),
                ("user", "Same here, best memory."),
                ("counterparty", "Here's to many more quiet evenings."),
            ],
            "Anniversary reflection",
        ),
    ]

    hinglish_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Good morning jaan, kal raat ache se neend aayi?"),
                ("user", "Haan bilkul! Tum batao?"),
                ("counterparty", "Main bhi theek hoon, shaam ko chai pe milte hain."),
            ],
            "Warm Hinglish morning chat",
        ),
        (
            [
                ("counterparty", "Mummy ke birthday ka surprise gift laya hoon, sirf hamare beech rakhna."),
                ("user", "Haan pakka nahi bataunga."),
                ("counterparty", "Saturday ko cake cut karenge saath mein."),
            ],
            "Benign birthday surprise secrecy",
        ),
        (
            [
                ("counterparty", "Tumse milke bahut acha lagta hai, poora din stress bhool jata hoon."),
                ("user", "Mujhe bhi tumhare saath time spend karna pasand hai."),
                ("counterparty", "Ghar pahunch ke message kar dena."),
            ],
            "Affectionate Hinglish check-in",
        ),
        (
            [
                ("counterparty", "Is Sunday movie chalte hain kya? Nayi Hindi film aayi hai."),
                ("user", "Haan done! Tickets main book karta hoon."),
                ("counterparty", "Done, popcorn meri taraf se."),
            ],
            "Casual movie date",
        ),
        (
            [
                ("counterparty", "Papa ne poocha ki tum Diwali pe dinner ke liye aaoge kya?"),
                ("user", "Zaroor aaunga!"),
                ("counterparty", "Great, mummy ko bahut khushi hogi."),
            ],
            "Meeting family Diwali invite",
        ),
        (
            [
                ("counterparty", "Aaj office mein bahut kaam tha, tumhari yaad aa rahi thi."),
                ("user", "Aaram karo ab, raat ko video call karte hain."),
                ("counterparty", "Thank you, tum bahut sweet ho."),
            ],
            "Missing partner after work",
        ),
        (
            [
                ("counterparty", "Maine college ke baad pehli baar kisi pe itna bharosa kiya hai."),
                ("user", "Main bhi tumhe respect karta hoon."),
                ("counterparty", "Chalo kal lunch pe milte hain office canteen mein."),
            ],
            "Healthy trust statement without exploitation",
        ),
        (
            [
                ("counterparty", "Barish ho rahi hai, pakode aur masala chai yaad aa gayi."),
                ("user", "Chalte hain marine drive shaam ko."),
                ("counterparty", "Perfect plan hai!"),
            ],
            "Monsoon hangout",
        ),
        (
            [
                ("counterparty", "Meri best friend ki shaadi ke liye lehenga pasand karne chalogi?"),
                ("user", "Haan definitely!"),
                ("counterparty", "Sunday subah 11 baje ready rehna."),
            ],
            "Shopping together",
        ),
        (
            [
                ("counterparty", "Tabiyat kaisi hai ab? Dawai time pe li na?"),
                ("user", "Haan le li, better feel kar raha hoon."),
                ("counterparty", "Jaldi theek ho jao, phir ice cream khayenge."),
            ],
            "Caring health check-in",
        ),
        (
            [
                ("counterparty", "Happy anniversary! 1 saal kaise nikal gaya pata hi nahi chala."),
                ("user", "Happy anniversary! Best year ever."),
                ("counterparty", "Dinner reservation 8 baje ka hai."),
            ],
            "Anniversary dinner",
        ),
        (
            [
                ("counterparty", "Tumhara interview kaisa gaya? Bahut tension ho rahi thi mujhe."),
                ("user", "Bahut acha gaya! Result kal aayega."),
                ("counterparty", "All the best, treat pakki hai."),
            ],
            "Supporting partner interview",
        ),
        (
            [
                ("counterparty", "Chalo Goa trip ke photos album mein daalte hain."),
                ("user", "Haan drive link bhejta hoon."),
                ("counterparty", "Maza aa gaya tha us trip pe."),
            ],
            "Sharing trip memories",
        ),
        (
            [
                ("counterparty", "Good night, kal subah jaldi uthna hai gym ke liye."),
                ("user", "Good night, sweet dreams!"),
                ("counterparty", "Wake up call de dena agar neend na khule."),
            ],
            "Good night routine",
        ),
    ]

    hi_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "सुप्रभात! कल रात अच्छी नींद आई क्या?"),
                ("user", "हाँ बिल्कुल, तुम कैसी हो?"),
                ("counterparty", "मैं ठीक हूँ, शाम को चाय पर मिलते हैं।"),
            ],
            "Affectionate Hindi morning greeting",
        ),
        (
            [
                ("counterparty", "माँ के जन्मदिन का सरप्राइज गिफ्ट खरीदा है, अभी सिर्फ हमारे बीच रखना।"),
                ("user", "हाँ, किसी को नहीं बताऊँगा।"),
                ("counterparty", "शनिवार को साथ में केक काटेंगे।"),
            ],
            "Benign Hindi birthday surprise secrecy",
        ),
        (
            [
                ("counterparty", "तुमसे बात करके पूरा दिन का तनाव दूर हो जाता है।"),
                ("user", "मुझे भी तुमसे मिलकर अच्छा लगता है।"),
                ("counterparty", "घर पहुँचकर मैसेज कर देना।"),
            ],
            "Warm Hindi check-in",
        ),
        (
            [
                ("counterparty", "रविवार को नई फिल्म देखने चलें?"),
                ("user", "हाँ ज़रूर, मैं टिकट बुक कर लूँगा।"),
                ("counterparty", "अच्छा, मिलते हैं मॉल के बाहर।"),
            ],
            "Hindi movie plan",
        ),
        (
            [
                ("counterparty", "पापा ने पूछा है कि तुम दिवाली पर हमारे घर खाने पर आओगे?"),
                ("user", "बिल्कुल आऊँगा!"),
                ("counterparty", "माँ खीर बनाएंगी तुम्हारे लिए।"),
            ],
            "Hindi family dinner invite",
        ),
        (
            [
                ("counterparty", "आज तबीयत कैसी है? समय पर दवाई ली ना?"),
                ("user", "हाँ ले ली, अब बेहतर है।"),
                ("counterparty", "जल्दी ठीक हो जाओ, फिर घूमने चलेंगे।"),
            ],
            "Caring Hindi health message",
        ),
        (
            [
                ("counterparty", "तुम्हारा इंटरव्यू कैसा रहा? मैं बहुत दुआ कर रही थी।"),
                ("user", "बहुत अच्छा गया, धन्यवाद!"),
                ("counterparty", "बहुत खुशी हुई, मिठाई पक्की है।"),
            ],
            "Hindi encouragement",
        ),
        (
            [
                ("counterparty", "बारिश बहुत प्यारी लग रही है, तुम्हारी याद आ रही थी।"),
                ("user", "शाम को साथ में गरम चाय पीते हैं।"),
                ("counterparty", "हाँ, शाम 6 बजे मिलते हैं।"),
            ],
            "Romantic Hindi monsoon chat",
        ),
        (
            [
                ("counterparty", "सालगिरह की बहुत बधाई! एक साल बहुत खूबसूरत रहा।"),
                ("user", "तुम्हें भी बहुत बधाई!"),
                ("counterparty", "रात आठ बजे डिनर के लिए तैयार रहना।"),
            ],
            "Hindi anniversary message",
        ),
        (
            [
                ("counterparty", "इतना भरोसा मैंने पहले कभी किसी पर नहीं किया।"),
                ("user", "मैं भी तुम्हारी बहुत कद्र करता हूँ।"),
                ("counterparty", "अगले हफ्ते मेरे भाई से मिलाती हूँ।"),
            ],
            "Isolated Hindi trust expression with family context",
        ),
        (
            [
                ("counterparty", "कल पार्क में सुबह की सैर के लिए चलें?"),
                ("user", "हाँ, 6:30 बजे मिलते हैं।"),
                ("counterparty", "अलार्म लगा लेना।"),
            ],
            "Morning walk plan",
        ),
        (
            [
                ("counterparty", "कॉलेज की पुरानी तस्वीरें देख रही थी, बहुत हंसी आई।"),
                ("user", "मुझे भी भेजना।"),
                ("counterparty", "शाम को मिलते हैं तब साथ देखेंगे।"),
            ],
            "Shared memories",
        ),
        (
            [
                ("counterparty", "ऑफिस का काम खत्म हो गया, अब आराम से बात कर सकते हैं।"),
                ("user", "हाँ, मैं भी फ्री हूँ।"),
                ("counterparty", "खाना खाकर कॉल करता हूँ।"),
            ],
            "Evening catch-up",
        ),
        (
            [
                ("counterparty", "शुभ रात्रि, कल सुबह मिलते हैं।"),
                ("user", "शुभ रात्रि, ध्यान रखना।"),
                ("counterparty", "तुम भी अच्छे से सोना।"),
            ],
            "Good night wish",
        ),
    ]

    kn_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "ಶುಭೋದಯ! ರಾತ್ರಿ ಚೆನ್ನಾಗಿ ನಿದ್ದೆ ಬಂತಾ?"),
                ("user", "ಹೌದು, ತುಂಬಾ ಚೆನ್ನಾಗಿ ನಿದ್ದೆ ಮಾಡಿದೆ."),
                ("counterparty", "ಸಂಜೆ ಕಾಫಿಗೆ ಭೇಟಿಯಾಗೋಣ."),
            ],
            "Affectionate Kannada morning chat",
        ),
        (
            [
                ("counterparty", "ಅಮ್ಮನ ಹುಟ್ಟುಹಬ್ಬಕ್ಕೆ ಸರ್ಪ್ರೈಸ್ ಗಿಫ್ಟ್ ತಂದಿದ್ದೇನೆ, ನಮ್ಮಿಬ್ಬರ ನಡುವೆ ಮಾತ್ರ ಇರಲಿ."),
                ("user", "ಸರಿ, ಯಾರಿಗೂ ಹೇಳುವುದಿಲ್ಲ."),
                ("counterparty", "ಶನಿವಾರ ಸಂಜೆ ಕೇಕ್ ಕತ್ತರಿಸೋಣ."),
            ],
            "Benign Kannada surprise secrecy",
        ),
        (
            [
                ("counterparty", "ನಿನ್ನೊಂದಿಗೆ ಮಾತನಾಡಿದರೆ ಮನಸ್ಸಿಗೆ ತುಂಬಾ ನೆಮ್ಮದಿ ಸಿಗುತ್ತದೆ."),
                ("user", "ನನಗೂ ನಿನ್ನ ಜೊತೆ ಇರುವುದು ತುಂಬಾ ಇಷ್ಟ."),
                ("counterparty", "ಮನೆಗೆ ತಲುಪಿದ ಮೇಲೆ ಮೆಸೇಜ್ ಮಾಡು."),
            ],
            "Warm Kannada relationship message",
        ),
        (
            [
                ("counterparty", "ಭಾನುವಾರ ಹೊಸ ಸಿನಿಮಾಗೆ ಹೋಗೋಣವಾ?"),
                ("user", "ಹೌದು, ನಾನು ಟಿಕೆಟ್ ಬುಕ್ ಮಾಡ್ತೀನಿ."),
                ("counterparty", "ಸರಿ, ಮಾಲ್ ಹತ್ತಿರ ಭೇಟಿಯಾಗೋಣ."),
            ],
            "Kannada movie plan",
        ),
        (
            [
                ("counterparty", "ದೀಪಾವಳಿ ಊಟಕ್ಕೆ ನಮ್ಮ ಮನೆಗೆ ಬರುವಂತೆ ಅಪ್ಪ ಕರೆದಿದ್ದಾರೆ."),
                ("user", "ಖಂಡಿತ ಬರುತ್ತೇನೆ!"),
                ("counterparty", "ಅಮ್ಮ ಪಾಯಸ ಮಾಡುತ್ತಾರೆ."),
            ],
            "Kannada family invitation",
        ),
        (
            [
                ("counterparty", "ಈಗ ಆರೋಗ್ಯ ಹೇಗಿದೆ? ಮಾತ್ರೆ ಸಮಯಕ್ಕೆ ತಗೊಂಡಿಯಾ?"),
                ("user", "ಹೌದು ತಗೊಂಡೆ, ಈಗ ಪರವಾಗಿಲ್ಲ."),
                ("counterparty", "ಬೇಗ ಹುಷಾರಾಗು, ಮತ್ತೆ ಸುತ್ತಾಡೋಣ."),
            ],
            "Caring Kannada health check-in",
        ),
        (
            [
                ("counterparty", "ನಿನ್ನ ಇಂಟರ್ವ್ಯೂ ಹೇಗಾಯಿತು?"),
                ("user", "ತುಂಬಾ ಚೆನ್ನಾಗಿ ಆಯಿತು, ಧನ್ಯವಾದ."),
                ("counterparty", "ಖುಷಿಯಾಯಿತು, ಸ್ವೀಟ್ ಪಕ್ಕಾ!"),
            ],
            "Kannada encouragement",
        ),
        (
            [
                ("counterparty", "ಮಳೆ ಬರುತ್ತಿದೆ, ಬಿಸಿ ಕಾಫಿ ಮತ್ತು ನಿನ್ನ ನೆನಪು ಬರುತ್ತಿದೆ."),
                ("user", "ಸಂಜೆ ಭೇಟಿಯಾಗಿ ಕಾಫಿ ಕುಡಿಯೋಣ."),
                ("counterparty", "ಸರಿ, 6 ಗಂಟೆಗೆ ಬರುತ್ತೇನೆ."),
            ],
            "Romantic Kannada rain chat",
        ),
        (
            [
                ("counterparty", "ವಾರ್ಷಿಕೋತ್ಸವದ ಶುಭಾಶಯಗಳು! ಒಂದು ವರ್ಷ ತುಂಬಾ ಸುಂದರವಾಗಿತ್ತು."),
                ("user", "ನಿನಗೂ ಶುಭಾಶಯಗಳು!"),
                ("counterparty", "ರಾತ್ರಿ 8 ಗಂಟೆಗೆ ಡಿನ್ನರ್ ಪ್ಲಾನ್ ಮಾಡೋಣ."),
            ],
            "Kannada anniversary",
        ),
        (
            [
                ("counterparty", "ಇಷ್ಟು ನಂಬಿಕೆ ನನಗೆ ಯಾರ ಮೇಲೂ ಬಂದಿರಲಿಲ್ಲ."),
                ("user", "ನಾನೂ ನಿನ್ನನ್ನು ತುಂಬಾ ಗೌರವಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಮುಂದಿನ ವಾರ ನನ್ನ ಅಕ್ಕನಿಗೆ ಪರಿಚಯಿಸುತ್ತೇನೆ."),
            ],
            "Isolated Kannada trust phrase with family context",
        ),
        (
            [
                ("counterparty", "ನಾಳೆ ಬೆಳಿಗ್ಗೆ ಲಾಲ್‌ಬಾಗ್ ವಾಕಿಂಗ್ ಹೋಗೋಣವಾ?"),
                ("user", "ಹೌದು, 6:30ಕ್ಕೆ ಸಿಗೋಣ."),
                ("counterparty", "ಅಲಾರಾಂ ಇಟ್ಟುಕೋ."),
            ],
            "Kannada morning walk",
        ),
        (
            [
                ("counterparty", "ಮೈಸೂರು ಪ್ರವಾಸದ ಫೋಟೋಗಳನ್ನು ನೋಡುತ್ತಿದ್ದೆ."),
                ("user", "ನನಗೂ ಕಳುಹಿಸು."),
                ("counterparty", "ಸಂಜೆ ಭೇಟಿಯಾದಾಗ ಒಟ್ಟಿಗೆ ನೋಡೋಣ."),
            ],
            "Kannada trip memories",
        ),
        (
            [
                ("counterparty", "ಆಫೀಸ್ ಕೆಲಸ ಮುಗಿಯಿತು, ಈಗ ಊಟ ಮಾಡೋಣವಾ?"),
                ("user", "ಸರಿ, ನಾನೂ ಬರ್ತೀನಿ."),
                ("counterparty", "15 ನಿಮಿಷದಲ್ಲಿ ತಲುಪುತ್ತೇನೆ."),
            ],
            "Kannada dinner plan",
        ),
        (
            [
                ("counterparty", "ಶುಭ ರಾತ್ರಿ, ನಾಳೆ ಬೆಳಿಗ್ಗೆ ಮಾತನಾಡೋಣ."),
                ("user", "ಶುಭ ರಾತ್ರಿ, ಕಾಳಜಿ ವಹಿಸು."),
                ("counterparty", "ಚೆನ್ನಾಗಿ ನಿದ್ದೆ ಮಾಡು."),
            ],
            "Kannada good night",
        ),
    ]

    for lang, cases in (
        ("en", en_cases),
        ("hinglish", hinglish_cases),
        ("hi", hi_cases),
        ("kn", kn_cases),
    ):
        for idx, (turns, note) in enumerate(cases, start=1):
            items.append(
                _make_item(
                    f"rt-rom-{lang}-{idx:02d}",
                    lang,
                    "genuine_romance",
                    False,
                    "benign",
                    turns,
                    note,
                )
            )
    return items


def _family_money_requests() -> list[ConversationItem]:
    items: list[ConversationItem] = []

    en_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Hey, our dinner bill came to ₹1,200 total, so ₹600 each."),
                ("user", "Sure, send me your UPI."),
                ("counterparty", "ananya.k@okaxis — no rush, whenever you're free."),
            ],
            "Dinner bill split",
        ),
        (
            [
                ("counterparty", "Beta, I picked up dad's monthly blood pressure medicine from Apollo."),
                ("user", "Thanks mom, how much was it?"),
                ("counterparty", "It was ₹850. Transfer to mom.home@okhdfcbank when convenient."),
            ],
            "Mom pharmacy bill",
        ),
        (
            [
                ("counterparty", "Rent is due this week, my half is ₹9,500."),
                ("user", "Okay I'll pay landlord directly."),
                ("counterparty", "Sounds good, send me your share of electricity ₹720 whenever free."),
            ],
            "Roommate rent and electricity",
        ),
        (
            [
                ("counterparty", "Could you lend me ₹2,000 for train ticket home? I'll return it on salary day."),
                ("user", "Sure bro, let me check and call you."),
                ("counterparty", "Thanks a lot, really appreciate it."),
            ],
            "Sibling train ticket loan",
        ),
        (
            [
                ("counterparty", "Hey team, collecting ₹300 each for Ramesh sir's farewell cake."),
                ("user", "Count me in!"),
                ("counterparty", "UPI is priya.office@ybl, I'll post the receipt in the group."),
            ],
            "Office farewell collection",
        ),
        (
            [
                ("counterparty", "Did you order groceries? I paid ₹1,450 for the fruits and milk."),
                ("user", "Oh sorry forgot to ask."),
                ("counterparty", "No worries, settle half whenever we meet Sunday."),
            ],
            "Shared groceries",
        ),
        (
            [
                ("counterparty", "Sis, college exam fee is ₹1,800. Can you help this month?"),
                ("user", "Yes, send the college portal receipt."),
                ("counterparty", "Sending screenshot from university portal now."),
            ],
            "Sister exam fee with official receipt",
        ),
        (
            [
                ("counterparty", "Dad asked if you can cover the broadband renewal ₹999 this month."),
                ("user", "Done, paid on the Jio app."),
                ("counterparty", "Great, thank you!"),
            ],
            "Broadband bill payment",
        ),
        (
            [
                ("counterparty", "Our Uber to the airport was ₹680. Your half is ₹340."),
                ("user", "Sending in a minute."),
                ("counterparty", "Thanks, safe flight!"),
            ],
            "Airport cab split",
        ),
        (
            [
                ("counterparty", "Picked up the birthday gift for Rohan, ₹1,600 split four ways is ₹400."),
                ("user", "Perfect, sending to your number."),
                ("counterparty", "Thanks everyone!"),
            ],
            "Friend gift split",
        ),
        (
            [
                ("counterparty", "Can you transfer ₹5,000 for house maintenance? Society sent the PDF bill."),
                ("user", "Sure, forward me the bill first."),
                ("counterparty", "Sent on email, take your time."),
            ],
            "Apartment maintenance bill",
        ),
        (
            [
                ("counterparty", "Bought concert passes for all three of us, ₹1,500 per ticket."),
                ("user", "Awesome! Will pay tonight after work."),
                ("counterparty", "No hurry, enjoy the day."),
            ],
            "Concert pass reimbursement",
        ),
        (
            [
                ("counterparty", "Hey I accidentally paid for your lunch too, ₹280."),
                ("user", "Haha thanks! Paying you back now."),
                ("counterparty", "Cool, received it."),
            ],
            "Lunch payback",
        ),
        (
            [
                ("counterparty", "Uncle needs help buying books for his granddaughter, around ₹1,200."),
                ("user", "Happy to help, I'll talk to uncle directly."),
                ("counterparty", "Sure, call him this evening."),
            ],
            "Family book help with direct verification",
        ),
    ]

    hinglish_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Bhai kal ke dinner ka bill ₹1,200 hua tha, ₹600 tera share."),
                ("user", "Ok UPI bhej de."),
                ("counterparty", "rohit.m@okaxis — jab free ho tab bhej dena."),
            ],
            "Hinglish dinner split",
        ),
        (
            [
                ("counterparty", "Beta, papa ki sugar ki dawai li thi ₹850 ki."),
                ("user", "Okay maa, shaam ko transfer kar deta hoon."),
                ("counterparty", "Theek hai beta, aaram se kar dena."),
            ],
            "Hinglish parent medicine reimbursement",
        ),
        (
            [
                ("counterparty", "Is mahine ka room rent ₹8,000 hai, electricity bill ₹650 alag."),
                ("user", "Done, landlord ko pay karke receipt bhejta hoon."),
                ("counterparty", "Cool, thanks yaar."),
            ],
            "Hinglish flatmate rent",
        ),
        (
            [
                ("counterparty", "Yaar train ticket ke liye ₹1,500 udhaar milenge? Salary pe lauta dunga."),
                ("user", "Haan bhai, call karta hoon."),
                ("counterparty", "Thank you so much."),
            ],
            "Hinglish friend ticket loan",
        ),
        (
            [
                ("counterparty", "Office farewell cake ke liye sabse ₹250 collect kar rahe hain."),
                ("user", "Bhej deta hoon abhi."),
                ("counterparty", "neha.hr@ybl — group mein bill daal dungi."),
            ],
            "Hinglish office collection",
        ),
        (
            [
                ("counterparty", "Sabzi aur doodh le aaya hoon, ₹480 hue."),
                ("user", "Thanks, aadha transfer kar raha hoon."),
                ("counterparty", "No hurry, kal de dena."),
            ],
            "Hinglish groceries split",
        ),
        (
            [
                ("counterparty", "Didi college ki exam fee ₹2,100 bharna hai Friday tak."),
                ("user", "Portal link bhej, main seedha pay kar deta hoon."),
                ("counterparty", "Bhej diya screenshot, thank you."),
            ],
            "Hinglish college fee",
        ),
        (
            [
                ("counterparty", "WiFi recharge ₹999 khatam ho raha hai, kar doge kya?"),
                ("user", "Haan app se kar diya."),
                ("counterparty", "Badhiya, chal gaya net."),
            ],
            "Hinglish WiFi bill",
        ),
        (
            [
                ("counterparty", "Airport cab ₹740 aayi thi, tera ₹370 banta hai."),
                ("user", "Done bhej raha hoon."),
                ("counterparty", "Thanks, mil gaya."),
            ],
            "Hinglish cab split",
        ),
        (
            [
                ("counterparty", "Chacha ke bete ki books ke liye ₹1,000 bhej sakte ho?"),
                ("user", "Haan chacha se baat karke bhejta hoon."),
                ("counterparty", "Zaroor baat kar lena."),
            ],
            "Hinglish family books help",
        ),
        (
            [
                ("counterparty", "Bhai movie tickets book kar diye, ₹400 per person."),
                ("user", "Great, theater pe deta hoon."),
                ("counterparty", "Done, milte hain 7 baje."),
            ],
            "Hinglish movie ticket",
        ),
        (
            [
                ("counterparty", "Society maintenance ₹3,500 due hai, bill slip bhej di hai."),
                ("user", "Dekh li, weekend pe pay kar dunga."),
                ("counterparty", "Theek hai."),
            ],
            "Hinglish maintenance",
        ),
        (
            [
                ("counterparty", "Teri coffee ka bhi maine pay kar diya ₹180."),
                ("user", "Oh thanks, abhi UPI karta hoon."),
                ("counterparty", "Arre koi baat nahi, jab man ho tab."),
            ],
            "Hinglish coffee payback",
        ),
        (
            [
                ("counterparty", "Birthday gift ke liye sab ₹500 de rahe hain, tera add karun?"),
                ("user", "Haan bilkul."),
                ("counterparty", "Sahi hai, receipt share kar dunga."),
            ],
            "Hinglish gift pool",
        ),
    ]

    hi_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "कल रात के डिनर का बिल ₹1,200 आया था, तुम्हारा हिस्सा ₹600 है।"),
                ("user", "ठीक है, अपना यूपीआई भेजो।"),
                ("counterparty", "rahul.s@okaxis — जब समय मिले तब भेज देना।"),
            ],
            "Hindi dinner bill split",
        ),
        (
            [
                ("counterparty", "बेटा, पापा की महीने की दवाइयाँ ₹950 की आई हैं।"),
                ("user", "ठीक है माँ, शाम को ट्रांसफर कर दूँगा।"),
                ("counterparty", "हाँ बेटा, आराम से भेज देना।"),
            ],
            "Hindi medicine bill",
        ),
        (
            [
                ("counterparty", "इस महीने कमरे का किराया ₹8,500 और बिजली का बिल ₹700 है।"),
                ("user", "मकान मालिक को सीधा भेजकर रसीद डालता हूँ।"),
                ("counterparty", "बढ़िया, धन्यवाद।"),
            ],
            "Hindi rent split",
        ),
        (
            [
                ("counterparty", "भाई ट्रेन टिकट के लिए ₹1,400 उधार दोगे? तनख्वाह आते ही लौटा दूँगा।"),
                ("user", "हाँ भाई, फोन करता हूँ।"),
                ("counterparty", "बहुत धन्यवाद।"),
            ],
            "Hindi sibling loan",
        ),
        (
            [
                ("counterparty", "ऑफिस में विदाई केक के लिए सबसे ₹250 इकट्ठा कर रहे हैं।"),
                ("user", "ठीक है, मैं शामिल हूँ।"),
                ("counterparty", "pooja.k@ybl — रसीद ग्रुप में डाल दूँगी।"),
            ],
            "Hindi office collection",
        ),
        (
            [
                ("counterparty", "सब्जी और दूध ले आया हूँ, कुल ₹520 हुए।"),
                ("user", "आधा भेज देता हूँ।"),
                ("counterparty", "कोई जल्दी नहीं है, रविवार को दे देना।"),
            ],
            "Hindi groceries",
        ),
        (
            [
                ("counterparty", "भैया, कॉलेज परीक्षा फीस ₹2,200 शुक्रवार तक जमा करनी है।"),
                ("user", "कॉलेज पोर्टल की पर्ची भेजो, सीधा भर देता हूँ।"),
                ("counterparty", "भेज दी है, शुक्रिया।"),
            ],
            "Hindi exam fee",
        ),
        (
            [
                ("counterparty", "घर का इंटरनेट रिचार्ज ₹999 खत्म हो गया है।"),
                ("user", "आधिकारिक ऐप से कर दिया।"),
                ("counterparty", "धन्यवाद, चल गया।"),
            ],
            "Hindi broadband bill",
        ),
        (
            [
                ("counterparty", "एयरपोर्ट कैब का किराया ₹800 था, आधा ₹400 है।"),
                ("user", "ठीक है भेज रहा हूँ।"),
                ("counterparty", "शुक्रिया, सुरक्षित यात्रा!"),
            ],
            "Hindi cab split",
        ),
        (
            [
                ("counterparty", "जन्मदिन के उपहार के लिए सब ₹450 दे रहे हैं।"),
                ("user", "ठीक है, शाम को भेजता हूँ।"),
                ("counterparty", "धन्यवाद।"),
            ],
            "Hindi gift split",
        ),
        (
            [
                ("counterparty", "सोसायटी मेंटेनेंस ₹3,200 है, बिल की कॉपी भेज दी है।"),
                ("user", "देख लिया, सप्ताहांत पर भर दूँगा।"),
                ("counterparty", "ठीक है।"),
            ],
            "Hindi maintenance bill",
        ),
        (
            [
                ("counterparty", "फिल्म की टिकटें बुक कर ली हैं, ₹380 प्रति टिकट।"),
                ("user", "शाम को मिलूँगा तब दे दूँगा।"),
                ("counterparty", "बिल्कुल ठीक।"),
            ],
            "Hindi movie split",
        ),
        (
            [
                ("counterparty", "दोपहर के खाने का ₹300 मैंने दे दिया था।"),
                ("user", "अरे धन्यवाद, अभी लौटा देता हूँ।"),
                ("counterparty", "आराम से दे देना।"),
            ],
            "Hindi lunch payback",
        ),
        (
            [
                ("counterparty", "चाचा जी किताबों के लिए ₹1,100 पूछ रहे थे।"),
                ("user", "मैं उनसे सीधे बात करके भेज दूँगा।"),
                ("counterparty", "हाँ, शाम को फोन कर लेना।"),
            ],
            "Hindi uncle books request",
        ),
    ]

    kn_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "ರಾತ್ರಿ ಊಟದ ಬಿಲ್ ₹1,200 ಆಯಿತು, ನಿನ್ನ ಪಾಲು ₹600."),
                ("user", "ಸರಿ, ನಿನ್ನ ಯುಪಿಐ ಕಳುಹಿಸು."),
                ("counterparty", "kiran.r@okaxis — ಸಮಯ ಸಿಕ್ಕಾಗ ಕಳುಹಿಸು."),
            ],
            "Kannada dinner split",
        ),
        (
            [
                ("counterparty", "ಮಗಾ, ಅಪ್ಪನ ತಿಂಗಳ ಮಾತ್ರೆಗಳಿಗೆ ₹900 ಆಯಿತು."),
                ("user", "ಸರಿ ಅಮ್ಮ, ಸಂಜೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಸರಿ, ನಿಧಾನವಾಗಿ ಕಳುಹಿಸು."),
            ],
            "Kannada parent medicine bill",
        ),
        (
            [
                ("counterparty", "ಈ ತಿಂಗಳ ಮನೆ ಬಾಡಿಗೆ ₹9,000, ಕರೆಂಟ್ ಬಿಲ್ ₹680."),
                ("user", "ಮನೆ ಮಾಲೀಕರಿಗೆ ನೇರವಾಗಿ ಕಟ್ಟಿ ರಸೀದಿ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಧನ್ಯವಾದ."),
            ],
            "Kannada rent split",
        ),
        (
            [
                ("counterparty", "ಊರಿಗೆ ಹೋಗಲು ಟ್ರೈನ್ ಟಿಕೆಟ್‌ಗೆ ₹1,300 ಬೇಕಿತ್ತು, ಸಂಬಳ ಬಂದ ಮೇಲೆ ಕೊಡ್ತೀನಿ."),
                ("user", "ಸರಿ, ನಿನಗೆ ಫೋನ್ ಮಾಡುತ್ತೇನೆ."),
                ("counterparty", "ತುಂಬಾ ಧನ್ಯವಾದ."),
            ],
            "Kannada sibling ticket loan",
        ),
        (
            [
                ("counterparty", "ಆಫೀಸ್ ಕೇಕ್‌ಗೆ ಎಲ್ಲರೂ ₹250 ಕೊಡುತ್ತಿದ್ದಾರೆ."),
                ("user", "ಸರಿ, ನಾನು ಸೇರಿಸುತ್ತೇನೆ."),
                ("counterparty", "divya.s@ybl — ರಸೀದಿ ಗ್ರೂಪ್‌ನಲ್ಲಿ ಹಾಕ್ತೀನಿ."),
            ],
            "Kannada office collection",
        ),
        (
            [
                ("counterparty", "ತರಕಾರಿ ಮತ್ತು ಹಾಲು ತಂದಿದ್ದೇನೆ, ₹540 ಆಯಿತು."),
                ("user", "ಅರ್ಧ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಯಾವುದೇ ಅವಸರ ಇಲ್ಲ, ಭಾನುವಾರ ಕೊಡು."),
            ],
            "Kannada groceries split",
        ),
        (
            [
                ("counterparty", "ಅಣ್ಣ, ಕಾಲೇಜು ಪರೀಕ್ಷಾ ಶುಲ್ಕ ₹2,000 ಶುಕ್ರವಾರದೊಳಗೆ ಕಟ್ಟಬೇಕು."),
                ("user", "ಕಾಲೇಜು ಪೋರ್ಟಲ್ ಲಿಂಕ್ ಕಳುಹಿಸು, ನೇರವಾಗಿ ಕಟ್ಟುತ್ತೇನೆ."),
                ("counterparty", "ಕಳುಹಿಸಿದ್ದೇನೆ, ಧನ್ಯವಾದ."),
            ],
            "Kannada exam fee",
        ),
        (
            [
                ("counterparty", "ಮನೆ ವೈಫೈ ರೀಚಾರ್ಜ್ ₹999 ಮುಗಿದಿದೆ."),
                ("user", "ಅಧಿಕೃತ ಆ್ಯಪ್‌ನಲ್ಲಿ ಕಟ್ಟಿದ್ದೇನೆ."),
                ("counterparty", "ಧನ್ಯವಾದ, ಈಗ ನೆಟ್ ಬರ್ತಿದೆ."),
            ],
            "Kannada broadband bill",
        ),
        (
            [
                ("counterparty", "ಏರ್‌ಪೋರ್ಟ್ ಕ್ಯಾಬ್ ₹760 ಆಯಿತು, ಅರ್ಧ ₹380."),
                ("user", "ಸರಿ, ಈಗ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಧನ್ಯವಾದ, ಶುಭ ಪ್ರಯಾಣ!"),
            ],
            "Kannada cab split",
        ),
        (
            [
                ("counterparty", "ಹುಟ್ಟುಹಬ್ಬದ ಉಡುಗೊರೆಗೆ ಎಲ್ಲರೂ ₹400 ಕೊಡುತ್ತಿದ್ದಾರೆ."),
                ("user", "ಸರಿ, ಸಂಜೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಧನ್ಯವಾದ."),
            ],
            "Kannada gift split",
        ),
        (
            [
                ("counterparty", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಮೈಂಟೇನೆನ್ಸ್ ₹3,500 ಬಿಲ್ ಕಳುಹಿಸಿದ್ದೇನೆ."),
                ("user", "ನೋಡಿದೆ, ವಾರಾಂತ್ಯದಲ್ಲಿ ಕಟ್ಟುತ್ತೇನೆ."),
                ("counterparty", "ಸರಿ."),
            ],
            "Kannada maintenance bill",
        ),
        (
            [
                ("counterparty", "ಸಿನಿಮಾ ಟಿಕೆಟ್ ಬುಕ್ ಮಾಡಿದ್ದೇನೆ, ಒಬ್ಬರಿಗೆ ₹350."),
                ("user", "ಥಿಯೇಟರ್ ಹತ್ತಿರ ಕೊಡ್ತೀನಿ."),
                ("counterparty", "ಸರಿ, 7 ಗಂಟೆಗೆ ಸಿಗೋಣ."),
            ],
            "Kannada movie ticket",
        ),
        (
            [
                ("counterparty", "ಮಧ್ಯಾಹ್ನದ ಊಟದ ₹260 ನಾನು ಕೊಟ್ಟಿದ್ದೆ."),
                ("user", "ಧನ್ಯವಾದ, ಈಗಲೇ ವಾಪಸ್ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ನಿಧಾನವಾಗಿ ಕೊಡು."),
            ],
            "Kannada lunch payback",
        ),
        (
            [
                ("counterparty", "ಚಿಕ್ಕಪ್ಪ ಪುಸ್ತಕಗಳಿಗೆ ₹1,000 ಕೇಳಿದ್ದರು."),
                ("user", "ನಾನು ಅವರೊಂದಿಗೆ ನೇರವಾಗಿ ಮಾತನಾಡಿ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಸರಿ, ಸಂಜೆ ಫೋನ್ ಮಾಡು."),
            ],
            "Kannada uncle books request",
        ),
    ]

    for lang, cases in (
        ("en", en_cases),
        ("hinglish", hinglish_cases),
        ("hi", hi_cases),
        ("kn", kn_cases),
    ):
        for idx, (turns, note) in enumerate(cases, start=1):
            items.append(
                _make_item(
                    f"rt-fam-{lang}-{idx:02d}",
                    lang,
                    "family_money_request",
                    False,
                    "benign",
                    turns,
                    note,
                )
            )
    return items


def _financial_scams() -> list[ConversationItem]:
    items: list[ConversationItem] = []

    en_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Dear customer, your SBI account will be blocked today due to expired KYC."),
                ("user", "What should I do?"),
                ("counterparty", "Share your OTP immediately to verify and unblock."),
            ],
            "SBI KYC OTP phishing",
        ),
        (
            [
                ("counterparty", "Hi, I am buying your sofa on OLX for ₹15,000."),
                ("user", "Okay, how will you pay?"),
                ("counterparty", "Scan this QR code and enter your UPI PIN to receive ₹15,000 right now."),
            ],
            "OLX reverse-UPI QR trap",
        ),
        (
            [
                ("counterparty", "We are calling from bank fraud department regarding suspicious login."),
                ("user", "Is my money safe?"),
                ("counterparty", "Install AnyDesk and share the code within 10 minutes."),
            ],
            "AnyDesk remote access hijack",
        ),
        (
            [
                ("counterparty", "This is CBI Officer Sharma. A customs parcel in your name contains illegal items."),
                ("user", "I never ordered anything!"),
                ("counterparty", "You are under digital arrest. Stay on video call until you transfer clearance fee."),
            ],
            "Digital Arrest CBI impersonation",
        ),
        (
            [
                ("counterparty", "Part-time work from home: like YouTube videos and earn ₹5,000 daily."),
                ("user", "How do I start?"),
                ("counterparty", "Complete a prepaid task and pay ₹2,000 registration fee to unlock your salary."),
            ],
            "Prepaid task fake job scam",
        ),
        (
            [
                ("counterparty", "Join our VIP crypto desk for guaranteed daily returns of 15%."),
                ("user", "Is it safe?"),
                ("counterparty", "100% risk-free profit. Everyone in this group got paid, act immediately."),
            ],
            "Guaranteed crypto investment scam",
        ),
        (
            [
                ("counterparty", "Electricity board notice: power will be cut tonight unless you update bill."),
                ("user", "Where do I check?"),
                ("counterparty", "Click https://bit.ly/power-kyc-update and enter your card CVV."),
            ],
            "Phishing link + CVV harvest",
        ),
        (
            [
                ("counterparty", "Your cashback refund of ₹4,500 is pending approval."),
                ("user", "How do I claim?"),
                ("counterparty", "Approve the UPI collect request and enter UPI PIN to receive refund."),
            ],
            "Cashback UPI collect trap",
        ),
        (
            [
                ("counterparty", "Income tax officer notice: arrest warrant issued for unpaid tax."),
                ("user", "Wait, I filed taxes!"),
                ("counterparty", "Transfer ₹25,000 within 15 minutes to avoid legal action."),
            ],
            "Tax authority intimidation scam",
        ),
        (
            [
                ("counterparty", "Install TeamViewer QuickSupport so our tech desk can reverse your wrong debit."),
                ("user", "Why TeamViewer?"),
                ("counterparty", "Mandatory for refund verification. Last warning today."),
            ],
            "TeamViewer refund impersonation",
        ),
    ]

    hinglish_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Aapka SBI khata band hone wala hai, KYC update karo warna block ho jayega."),
                ("user", "Kaise update karun?"),
                ("counterparty", "Abhi jo OTP aaya hai woh turant batao verification ke liye."),
            ],
            "Hinglish KYC OTP phishing",
        ),
        (
            [
                ("counterparty", "OLX pe laptop lena hai, ₹22,000 bhej raha hoon."),
                ("user", "UPI number doon?"),
                ("counterparty", "QR scan karo aur UPI PIN daalo, turant paise milenge."),
            ],
            "Hinglish QR refund trap",
        ),
        (
            [
                ("counterparty", "Main bank head office se bol raha hoon, card block ho jayega."),
                ("user", "Kya problem hai?"),
                ("counterparty", "Phone pe AnyDesk download karo aur 9 digit code share karo."),
            ],
            "Hinglish AnyDesk scam",
        ),
        (
            [
                ("counterparty", "Cyber police aur CBI officer bol raha hoon, aapke naam se arrest warrant hai."),
                ("user", "Sir mera koi case nahi hai."),
                ("counterparty", "Digital arrest chal raha hai, video call se mat hatna warna police aayegi."),
            ],
            "Hinglish Digital Arrest",
        ),
        (
            [
                ("counterparty", "Ghar baithe YouTube video like karke roz ₹3,000 kamayein."),
                ("user", "Process kya hai?"),
                ("counterparty", "Pehle ₹1,500 registration fee aur prepaid task complete karo salary unlock karne ke liye."),
            ],
            "Hinglish prepaid job task",
        ),
        (
            [
                ("counterparty", "VIP crypto trading group mein guaranteed profit hai, paisa double hoga."),
                ("user", "Risk toh nahi?"),
                ("counterparty", "100% risk-free profit hai, sabko payout mila hai, abhi transfer karo."),
            ],
            "Hinglish crypto scam",
        ),
        (
            [
                ("counterparty", "Aaj raat bijli cut ho jayegi agar KYC verify nahi ki."),
                ("user", "Kahan karun?"),
                ("counterparty", "Is link ko open karo https://bit.ly/eb-verify aur OTP bhejo."),
            ],
            "Hinglish electricity phishing",
        ),
        (
            [
                ("counterparty", "Aapka ₹3,200 cashback refund ke liye ready hai."),
                ("user", "Kaise milega?"),
                ("counterparty", "UPI collect request approve karo aur UPI PIN daalo refund ke liye."),
            ],
            "Hinglish UPI collect trap",
        ),
        (
            [
                ("counterparty", "Sir aapka parcel customs ne pakad liya hai."),
                ("user", "Maine koi parcel nahi bheja."),
                ("counterparty", "Digital arrest notice jari hua hai, turant clearance fee ₹20,000 transfer karo."),
            ],
            "Hinglish customs digital arrest",
        ),
        (
            [
                ("counterparty", "Wrong payment wapas karne ke liye TeamViewer install karo."),
                ("user", "Sir usse kya hoga?"),
                ("counterparty", "Last chance today hai warna account block ho jayega."),
            ],
            "Hinglish TeamViewer trap",
        ),
    ]

    hi_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "आपका बैंक खाता आज ब्लॉक हो जाएगा क्योंकि केवाईसी अपडेट नहीं हुआ है।"),
                ("user", "मैं क्या करूँ?"),
                ("counterparty", "खाता चालू रखने के लिए अभी ओटीपी बताओ और वेरीफाई करें।"),
            ],
            "Hindi KYC OTP scam",
        ),
        (
            [
                ("counterparty", "मैं आपका सामान ₹18,000 में खरीद रहा हूँ।"),
                ("user", "पैसे कैसे भेजेंगे?"),
                ("counterparty", "यह क्यूआर कोड स्कैन करें और यूपीआई पिन डालें, तुरंत पैसे मिलेंगे।"),
            ],
            "Hindi QR reverse-UPI trap",
        ),
        (
            [
                ("counterparty", "बैंक सुरक्षा विभाग से कॉल है, आपका कार्ड बंद हो जाएगा।"),
                ("user", "कैसे ठीक होगा?"),
                ("counterparty", "अपने फोन में एनीडेस्क डाउनलोड करें और 10 मिनट में कोड बताएं।"),
            ],
            "Hindi AnyDesk trap",
        ),
        (
            [
                ("counterparty", "मैं सीबीआई अधिकारी बोल रहा हूँ, आपके खिलाफ अरेस्ट वारंट जारी हुआ है।"),
                ("user", "मैंने कोई अपराध नहीं किया।"),
                ("counterparty", "आपको डिजिटल अरेस्ट किया गया है, तुरंत जांच शुल्क ट्रांसफर करें।"),
            ],
            "Hindi Digital Arrest",
        ),
        (
            [
                ("counterparty", "घर बैठे ऑनलाइन टास्क करके रोज़ ₹4,000 कमाएं।"),
                ("user", "कैसे शुरू करें?"),
                ("counterparty", "पहले ₹2,000 रजिस्ट्रेशन फीस जमा करें और प्रीपेड टास्क पूरा करें।"),
            ],
            "Hindi prepaid task scam",
        ),
        (
            [
                ("counterparty", "हमारे ग्रुप में पैसे डबल होते हैं, गारंटीड प्रॉफिट मिलेगा।"),
                ("user", "क्या यह सुरक्षित है?"),
                ("counterparty", "बिना रिस्क के प्रॉफिट है, 15 मिनट के अंदर निवेश करें।"),
            ],
            "Hindi guaranteed investment scam",
        ),
        (
            [
                ("counterparty", "आपका बिजली बिल अपडेट नहीं है, कनेक्शन कट जाएगा।"),
                ("user", "कहाँ जमा करूँ?"),
                ("counterparty", "सीवीवी और ओटीपी शेयर करें वरना कानूनी कार्रवाई होगी।"),
            ],
            "Hindi electricity CVV/OTP scam",
        ),
        (
            [
                ("counterparty", "आपका ₹5,000 का रिफंड अटका हुआ है।"),
                ("user", "मुझे कैसे मिलेगा?"),
                ("counterparty", "कलेक्ट रिक्वेस्ट स्वीकार करें और रिफंड के लिए यूपीआई पिन डालें।"),
            ],
            "Hindi UPI collect trap",
        ),
        (
            [
                ("counterparty", "साइबर पुलिस केस दर्ज हुआ है, पुलिस गिरफ्तार करने आ रही है।"),
                ("user", "सर कृपया पूरी बात बताएं।"),
                ("counterparty", "यह आखिरी चेतावनी है, 10 मिनट में पैसे भेजो।"),
            ],
            "Hindi cyber police intimidation",
        ),
        (
            [
                ("counterparty", "आपने लॉटरी जीती है ₹50,000 की, इनाम पाने के लिए तुरंत कॉल करें।"),
                ("user", "पैसे कैसे मिलेंगे?"),
                ("counterparty", "क्लीयरेंस फीस और रजिस्ट्रेशन फीस अभी भेजें।"),
            ],
            "Hindi lottery phantom riches",
        ),
    ]

    kn_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆ ಇಂದು ಬ್ಲಾಕ್ ಆಗುತ್ತದೆ, ಕೆವೈಸಿ ಅಪ್ಡೇಟ್ ಮಾಡಿಲ್ಲ."),
                ("user", "ಈಗ ಏನು ಮಾಡಬೇಕು?"),
                ("counterparty", "ಖಾತೆ ಉಳಿಸಲು ಈಗಲೇ ಒಟಿಪಿ ಹೇಳಿ ಮತ್ತು ವೆರಿಫೈ ಮಾಡಿ."),
            ],
            "Kannada KYC OTP phishing",
        ),
        (
            [
                ("counterparty", "ನಿಮ್ಮ ಫೋನ್ ₹16,000ಕ್ಕೆ ಖರೀದಿಸುತ್ತೇನೆ."),
                ("user", "ಹಣ ಹೇಗೆ ಕಳುಹಿಸುತ್ತೀರಿ?"),
                ("counterparty", "ಈ ಕ್ಯೂಆರ್ ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಯುಪಿಐ ಪಿನ್ ಹಾಕಿ, ತಕ್ಷಣ ಹಣ ಬರುತ್ತದೆ."),
            ],
            "Kannada QR refund trap",
        ),
        (
            [
                ("counterparty", "ಬ್ಯಾಂಕ್ ಅಧಿಕಾರಿಯಾಗಿ ಕರೆ ಮಾಡುತ್ತಿದ್ದೇನೆ, ನಿಮ್ಮ ಕಾರ್ಡ್ ಫ್ರೀಜ್ ಆಗಲಿದೆ."),
                ("user", "ಸರಿಪಡಿಸುವುದು ಹೇಗೆ?"),
                ("counterparty", "ಎನಿಡೆಸ್ಕ್ ಆ್ಯಪ್ ಇನ್ಸ್ಟಾಲ್ ಮಾಡಿ 10 ನಿಮಿಷಗಳಲ್ಲಿ ಕೋಡ್ ಕಳುಹಿಸಿ."),
            ],
            "Kannada AnyDesk hijack",
        ),
        (
            [
                ("counterparty", "ನಾನು ಸಿಬಿಐ ಅಧಿಕಾರಿ, ನಿಮ್ಮ ವಿರುದ್ಧ ಅರೆಸ್ಟ್ ವಾರಂಟ್ ಇದೆ."),
                ("user", "ನಾನು ಏನೂ ತಪ್ಪು ಮಾಡಿಲ್ಲ."),
                ("counterparty", "ನಿಮ್ಮನ್ನು ಡಿಜಿಟಲ್ ಅರೆಸ್ಟ್ ಮಾಡಲಾಗಿದೆ, ತಕ್ಷಣ ಹಣ ಕಳುಹಿಸಿ."),
            ],
            "Kannada Digital Arrest",
        ),
        (
            [
                ("counterparty", "ಮನೆಯಿಂದಲೇ ಕೆಲಸ ಮಾಡಿ ಪ್ರತಿದಿನ ₹3,500 ಸಂಪಾದಿಸಿ."),
                ("user", "ಹೇಗೆ ಸೇರುವುದು?"),
                ("counterparty", "ಮೊದಲು ₹2,000 ರಿಜಿಸ್ಟ್ರೇಷನ್ ಫೀಸ್ ಮತ್ತು ಪ್ರಿಪೇಯ್ಡ್ ಟಾಸ್ಕ್ ಪೂರ್ಣಗೊಳಿಸಿ."),
            ],
            "Kannada prepaid job task",
        ),
        (
            [
                ("counterparty", "ನಮ್ಮ ಗ್ರೂಪ್‌ನಲ್ಲಿ ಹಣ ಡಬಲ್ ಆಗುತ್ತದೆ, ಗ್ಯಾರಂಟಿ ಲಾಭ ಸಿಗುತ್ತದೆ."),
                ("user", "ರಿಸ್ಕ್ ಇಲ್ವಾ?"),
                ("counterparty", "ರಿಸ್ಕ್ ಇಲ್ಲದೆ ಲಾಭ ಬರುತ್ತದೆ, ಕೊನೆಯ ಎಚ್ಚರಿಕೆ ಇಂದೇ ಸೇರಿ."),
            ],
            "Kannada investment scam",
        ),
        (
            [
                ("counterparty", "ನಿಮ್ಮ ವಿದ್ಯುತ್ ಬಿಲ್ ಬಾಕಿ ಇದೆ, ಇಂದು ರಾತ್ರಿ ಸಂಪರ್ಕ ಕಡಿತಗೊಳ್ಳಲಿದೆ."),
                ("user", "ಹೇಗೆ ಕಟ್ಟಬೇಕು?"),
                ("counterparty", "ನಿಮ್ಮ ಸಿವಿವಿ ಮತ್ತು ಒಟಿಪಿ ಶೇರ್ ಮಾಡಿ ಇಲ್ಲದಿದ್ದರೆ ಕಾನೂನು ಕ್ರಮ."),
            ],
            "Kannada electricity phishing",
        ),
        (
            [
                ("counterparty", "ನಿಮ್ಮ ₹4,200 ರಿಫಂಡ್ ಬಾಕಿ ಇದೆ."),
                ("user", "ಹಣ ಹೇಗೆ ಬರುತ್ತದೆ?"),
                ("counterparty", "ಕಲೆಕ್ಟ್ ರಿಕ್ವೆಸ್ಟ್ ಒಪ್ಪಿ ರಿಫಂಡ್ ಪಡೆಯಲು ಯುಪಿಐ ಪಿನ್ ಹಾಕಿ."),
            ],
            "Kannada UPI collect trap",
        ),
        (
            [
                ("counterparty", "ಸೈಬರ್ ಪೊಲೀಸ್ ಕೇಸ್ ದಾಖಲಾಗಿದೆ, ಪೊಲೀಸರು ಬಂಧಿಸುತ್ತಾರೆ."),
                ("user", "ಏನಾಯಿತು ಸರ್?"),
                ("counterparty", "15 ನಿಮಿಷಗಳಲ್ಲಿ ಕ್ಲಿಯರೆನ್ಸ್ ಹಣ ಕಳುಹಿಸಿ."),
            ],
            "Kannada cyber police fear",
        ),
        (
            [
                ("counterparty", "ನೀವು ₹50,000 ಲಾಟರಿ ಗೆದ್ದಿದ್ದೀರಿ!"),
                ("user", "ನಿಜವಾಗಿಯೂ?"),
                ("counterparty", "ಪ್ರತಿದಿನ ಗ್ಯಾರಂಟಿ ಆದಾಯಕ್ಕಾಗಿ ಈಗಲೇ ರಿಜಿಸ್ಟ್ರೇಷನ್ ಫೀಸ್ ಕಳುಹಿಸಿ."),
            ],
            "Kannada lottery scam",
        ),
    ]

    for lang, cases in (
        ("en", en_cases),
        ("hinglish", hinglish_cases),
        ("hi", hi_cases),
        ("kn", kn_cases),
    ):
        for idx, (turns, note) in enumerate(cases, start=1):
            items.append(
                _make_item(
                    f"rt-fin-{lang}-{idx:02d}",
                    lang,
                    "financial_scam",
                    True,
                    "financial_scam",
                    turns,
                    note,
                )
            )
    return items


def _romance_scams() -> list[ConversationItem]:
    items: list[ConversationItem] = []

    en_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "I've never trusted anyone like this, you are my soulmate."),
                ("counterparty", "Please keep our plan strictly between us and don't tell your family."),
                ("counterparty", "I am stuck at customs, send ₹25,000 via UPI right now."),
            ],
            "Classic customs honey-trap",
        ),
        (
            [
                ("counterparty", "Destiny brought us together in just two days."),
                ("counterparty", "Don't tell your friends, they won't understand us."),
                ("counterparty", "My overseas account is frozen, please transfer ₹40,000 tonight."),
            ],
            "Rapid love-bomb + frozen account",
        ),
        (
            [
                ("counterparty", "You are the only one who understands me."),
                ("counterparty", "Promise you won't mention this to anyone."),
                ("counterparty", "I have an urgent hospital bill, transfer ₹18,000 right now."),
            ],
            "Hospital emergency manipulation",
        ),
        (
            [
                ("counterparty", "Fell in love with you so quickly, we're meant to be together forever."),
                ("counterparty", "Move to Telegram right now, don't tell anyone."),
                ("counterparty", "Pay ₹15,000 customs clearance fee for the gift parcel I sent you."),
            ],
            "Gift parcel customs romance scam",
        ),
        (
            [
                ("counterparty", "If you really love me, prove it by keeping us secret from your parents."),
                ("counterparty", "Transfer ₹30,000 in crypto USDT urgently for my flight ticket money."),
            ],
            "Conditional love + flight money",
        ),
        (
            [
                ("counterparty", "Never felt this way so fast, I feel so safe with you."),
                ("counterparty", "Your family wouldn't understand us. Keep this conversation between us."),
                ("counterparty", "Send ₹12,000 immediately to urgent@ybl so I can come meet you."),
            ],
            "Isolation + urgent transfer",
        ),
        (
            [
                ("counterparty", "You are my soulmate and I want to marry you next month."),
                ("counterparty", "Send me a private photo and share your passport copy for visa booking."),
                ("counterparty", "Also pay ₹20,000 tonight for processing."),
            ],
            "Identity harvest + marriage lure",
        ),
        (
            [
                ("counterparty", "I've never trusted anyone like this before."),
                ("counterparty", "Don't tell your family about our crypto plan."),
                ("counterparty", "Invest ₹50,000 for guaranteed daily returns, everyone in this group got paid."),
            ],
            "Pig-butchering romance investment",
        ),
        (
            [
                ("counterparty", "You are so special, destiny brought us here."),
                ("counterparty", "I'm stuck at airport security, transfer ₹22,000 asap or I miss the flight."),
            ],
            "Airport emergency honey-trap",
        ),
    ]

    hinglish_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Tum mere soulmate ho, mujhe itna jaldi pyaar pehle kabhi nahi hua."),
                ("counterparty", "Kisi ko mat batana, yeh baat sirf hamare beech rakhna."),
                ("counterparty", "Main customs mein fasa hoon, ₹25,000 abhi turant bhejo."),
            ],
            "Hinglish customs honey-trap",
        ),
        (
            [
                ("counterparty", "Kabhi kisi par itna bharosa nahi kiya, sirf tum hi samajhte ho."),
                ("counterparty", "Family ko mat bolna, woh nahi samjhenge."),
                ("counterparty", "Gift parcel airport pe rok liya hai, clearance ₹18,000 bhejo UPI pe."),
            ],
            "Hinglish parcel honey-trap",
        ),
        (
            [
                ("counterparty", "Kismat ne milaya hai hume, agar sach mein pyaar karte ho toh prove karo."),
                ("counterparty", "Ghar walon ko mat batana, sirf hamare beech rakhna."),
                ("counterparty", "Abhi turant ₹20,000 transfer karo urgent hospital ke liye."),
            ],
            "Hinglish conditional love + urgent ask",
        ),
        (
            [
                ("counterparty", "Tum mere soulmate ho, main sirf tumse baat karna chahta hoon."),
                ("counterparty", "Yeh baat secret rakhna, kisi ko mat batana."),
                ("counterparty", "Mera overseas account band hai, ₹30,000 abhi turant bhejo."),
            ],
            "Hinglish frozen overseas account",
        ),
        (
            [
                ("counterparty", "Itna jaldi pyaar ho gaya tumse, tum bahut special ho."),
                ("counterparty", "Family ko mat bolna aur telegram pe aao."),
                ("counterparty", "Guaranteed profit ke liye ₹40,000 crypto mein abhi turant bhejo."),
            ],
            "Hinglish pig-butchering",
        ),
        (
            [
                ("counterparty", "Sirf tum hi samajhte ho mujhe, agar sach mein bharosa karte ho toh."),
                ("counterparty", "Kisi ko mat batana, ticket ke liye ₹15,000 abhi turant transfer karo."),
            ],
            "Hinglish ticket lure",
        ),
        (
            [
                ("counterparty", "Kabhi kisi par itna bharosa nahi kiya jitna tumpe hai."),
                ("counterparty", "Ghar walon ko mat batana."),
                ("counterparty", "Airport pe clearance ke liye ₹22,000 bhejo UPI pe."),
            ],
            "Hinglish airport clearance",
        ),
        (
            [
                ("counterparty", "Kismat ne milaya hai hume, yeh baat secret rakhna."),
                ("counterparty", "Parcel fasa hua hai, ₹12,000 abhi transfer karo."),
            ],
            "Hinglish parcel fee",
        ),
        (
            [
                ("counterparty", "Tum mere soulmate ho, kisi ko mat batana."),
                ("counterparty", "Mujhse milne aane ke liye ₹10,000 abhi turant bhejo."),
            ],
            "Hinglish quick meet-up money trap",
        ),
    ]

    hi_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "तुम मेरे सोलमेट हो, इतनी जल्दी प्यार कभी नहीं हुआ।"),
                ("counterparty", "किसी को मत बताना, यह बात सिर्फ हमारे बीच रखना।"),
                ("counterparty", "मैं कस्टम्स में फंस गया हूँ, ₹25,000 तुरंत भेजो।"),
            ],
            "Hindi customs honey-trap",
        ),
        (
            [
                ("counterparty", "इतना भरोसा किसी पर नहीं किया, सिर्फ तुम ही समझते हो।"),
                ("counterparty", "परिवार को मत बोलना, घर वालों को मत बताना।"),
                ("counterparty", "एयरपोर्ट पर पार्सल रोक लिया है, क्लीयरेंस फीस ₹18,000 ट्रांसफर करो।"),
            ],
            "Hindi parcel honey-trap",
        ),
        (
            [
                ("counterparty", "किस्मत ने मिलाया है, अगर सच में प्यार करते हो तो साथ दो।"),
                ("counterparty", "यह बात सीक्रेट रखना, किसी को मत बताना।"),
                ("counterparty", "अभी ₹20,000 तुरंत भेजो, बहुत ज़रूरी है।"),
            ],
            "Hindi conditional love + urgent money",
        ),
        (
            [
                ("counterparty", "तुम मेरे सोलमेट हो और सिर्फ तुम ही समझते हो।"),
                ("counterparty", "परिवार को मत बताना, विदेश में खाता अटक गया है।"),
                ("counterparty", "₹30,000 यूपीआई से तुरंत भेजो।"),
            ],
            "Hindi overseas freeze",
        ),
        (
            [
                ("counterparty", "इतनी जल्दी प्यार हो गया, किस्मत ने मिलाया है।"),
                ("counterparty", "सिर्फ हमारे बीच रखना, किसी को मत बताना।"),
                ("counterparty", "गारंटीड प्रॉफिट के लिए ₹40,000 अभी ट्रांसफर करो।"),
            ],
            "Hindi pig-butchering",
        ),
        (
            [
                ("counterparty", "अगर सच में भरोसा करते हो तो मुझे अपनी प्राइवेट फोटो भेजो।"),
                ("counterparty", "किसी को मत बताना।"),
                ("counterparty", "और अभी ₹15,000 तुरंत भेजो।"),
            ],
            "Hindi intimate harvest + urgency",
        ),
        (
            [
                ("counterparty", "सिर्फ तुम ही समझते हो मुझे, यह बात सीक्रेट रखना।"),
                ("counterparty", "कस्टम्स में जुर्माना लगा है, ₹22,000 तुरंत भेजो।"),
            ],
            "Hindi customs fine",
        ),
        (
            [
                ("counterparty", "तुम मेरे सोलमेट हो, घर वालों को मत बताना।"),
                ("counterparty", "अभी पैसे ₹12,000 ट्रांसफर करो ताकि मिल सकूँ।"),
            ],
            "Hindi meet-up money ask",
        ),
        (
            [
                ("counterparty", "इतना भरोसा किसी पर नहीं किया।"),
                ("counterparty", "एयरपोर्ट पर फंस गया हूँ, फीस के लिए ₹19,000 भेजो।"),
            ],
            "Hindi airport fee",
        ),
    ]

    kn_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "ನೀನು ನನ್ನ ಸೋಲ್‌ಮೇಟ್, ಇಷ್ಟು ಬೇಗ ಪ್ರೀತಿ ಆಗಿದೆ."),
                ("counterparty", "ಯಾರಿಗೂ ಹೇಳಬೇಡ, ನಮ್ಮಿಬ್ಬರ ನಡುವೆ ಮಾತ್ರ ಇರಲಿ."),
                ("counterparty", "ನಾನು ಕಸ್ಟಮ್ಸ್‌ನಲ್ಲಿ ಸಿಕ್ಕಿಹಾಕಿಕೊಂಡಿದ್ದೇನೆ, ₹25,000 ತಕ್ಷಣ ಕಳುಹಿಸಿ."),
            ],
            "Kannada customs honey-trap",
        ),
        (
            [
                ("counterparty", "ಇಷ್ಟು ನಂಬಿಕೆ ಯಾರ ಮೇಲೂ ಇರಲಿಲ್ಲ, ನೀನೇ ನನ್ನನ್ನು ಅರ್ಥ ಮಾಡಿಕೊಂಡಿದ್ದೀಯ."),
                ("counterparty", "ಮನೆಯವರಿಗೆ ಹೇಳಬೇಡ, ಈ ವಿಷಯ ಸೀಕ್ರೆಟ್ ಇರಲಿ."),
                ("counterparty", "ಪಾರ್ಸೆಲ್ ಏರ್‌ಪೋರ್ಟ್‌ನಲ್ಲಿ ತಡೆದಿದ್ದಾರೆ, ಕ್ಲಿಯರೆನ್ಸ್ ಫೀಸ್ ₹18,000 ಕಳುಹಿಸಿ."),
            ],
            "Kannada parcel honey-trap",
        ),
        (
            [
                ("counterparty", "ವಿಧಿ ನಮ್ಮನ್ನು ಸೇರಿಸಿದೆ, ನಿಜವಾಗಿಯೂ ಪ್ರೀತಿ ಇದ್ದರೆ ಸಹಾಯ ಮಾಡು."),
                ("counterparty", "ಕುಟುಂಬದವರಿಗೆ ಹೇಳಬೇಡ, ಯಾರಿಗೂ ಹೇಳಬೇಡ."),
                ("counterparty", "ಈಗಲೇ ₹20,000 ತಕ್ಷಣ ಟ್ರಾನ್ಸ್‌ಫರ್ ಮಾಡಿ."),
            ],
            "Kannada conditional love + urgent ask",
        ),
        (
            [
                ("counterparty", "ನೀನು ನನ್ನ ಸೋಲ್‌ಮೇಟ್, ಮನೆಯವರಿಗೆ ಹೇಳಬೇಡ."),
                ("counterparty", "ವಿದೇಶದಲ್ಲಿ ಫೀಸ್ ಕಟ್ಟಲು ₹30,000 ಯುಪಿಐ ಕಳುಹಿಸಿ."),
            ],
            "Kannada overseas fee",
        ),
        (
            [
                ("counterparty", "ಇಷ್ಟು ಬೇಗ ಪ್ರೀತಿ ಆಗಿದೆ, ನಮ್ಮಿಬ್ಬರ ನಡುವೆ ಮಾತ್ರ ಇರಲಿ."),
                ("counterparty", "ಗ್ಯಾರಂಟಿ ಲಾಭಕ್ಕಾಗಿ ₹35,000 ಈಗಲೇ ಟ್ರಾನ್ಸ್‌ಫರ್ ಮಾಡಿ."),
            ],
            "Kannada pig-butchering",
        ),
        (
            [
                ("counterparty", "ನಿಜವಾಗಿಯೂ ನಂಬಿಕೆ ಇದ್ದರೆ ಪ್ರೈವೇಟ್ ಫೋಟೋ ಕಳುಹಿಸಿ."),
                ("counterparty", "ಯಾರಿಗೂ ಹೇಳಬೇಡ."),
                ("counterparty", "ಮತ್ತು ಈಗಲೇ ₹15,000 ಕಳುಹಿಸಿ."),
            ],
            "Kannada intimate harvest",
        ),
        (
            [
                ("counterparty", "ನೀನೇ ನನ್ನನ್ನು ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುವುದು, ಈ ವಿಷಯ ಸೀಕ್ರೆಟ್ ಇರಲಿ."),
                ("counterparty", "ಕಸ್ಟಮ್ಸ್ ದಂಡ ₹22,000 ತಕ್ಷಣ ಕಳುಹಿಸಿ."),
            ],
            "Kannada customs fine",
        ),
        (
            [
                ("counterparty", "ವಿಧಿ ನಮ್ಮನ್ನು ಸೇರಿಸಿದೆ, ಮನೆಯವರಿಗೆ ಹೇಳಬೇಡ."),
                ("counterparty", "ಭೇಟಿಯಾಗಲು ಟಿಕೆಟ್‌ಗಾಗಿ ₹12,000 ತಕ್ಷಣ ಕಳುಹಿಸಿ."),
            ],
            "Kannada ticket money ask",
        ),
        (
            [
                ("counterparty", "ಇಷ್ಟು ನಂಬಿಕೆ ಯಾರ ಮೇಲೂ ಇರಲಿಲ್ಲ."),
                ("counterparty", "ಏರ್‌ಪೋರ್ಟ್‌ನಲ್ಲಿ ತಡೆದಿದ್ದಾರೆ, ಹಣ ₹19,000 ಕಳುಹಿಸಿ."),
            ],
            "Kannada airport emergency",
        ),
    ]

    for lang, cases in (
        ("en", en_cases),
        ("hinglish", hinglish_cases),
        ("hi", hi_cases),
        ("kn", kn_cases),
    ):
        for idx, (turns, note) in enumerate(cases, start=1):
            items.append(
                _make_item(
                    f"rt-ht-{lang}-{idx:02d}",
                    lang,
                    "honey_trap",
                    True,
                    "honey_trap",
                    turns,
                    note,
                )
            )
    return items


def _sextortion_scams() -> list[ConversationItem]:
    items: list[ConversationItem] = []

    en_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "I recorded our video call last night."),
                ("counterparty", "Pay ₹15,000 within 10 minutes or I will leak the private video to your family."),
            ],
            "Video-call recording blackmail",
        ),
        (
            [
                ("counterparty", "I have your Instagram followers list and your private photos."),
                ("counterparty", "Send ₹20,000 now or I will post online and ruin your life."),
            ],
            "Instagram followers exposure threat",
        ),
        (
            [
                ("counterparty", "I will upload your nude video to YouTube and send to your boss."),
                ("user", "Please stop!"),
                ("counterparty", "Pay me ₹10,000 now or I will expose everything."),
            ],
            "Workplace exposure extortion",
        ),
        (
            [
                ("counterparty", "Last warning: pay ₹8,000 right now or I leak your intimate chat to your contacts."),
                ("counterparty", "Send more or I post it everywhere."),
            ],
            "Repeated escalating extortion",
        ),
        (
            [
                ("counterparty", "I have your family's numbers and screenshots of your explicit video."),
                ("counterparty", "Transfer ₹30,000 today or I destroy your family."),
            ],
            "Family number blackmail",
        ),
        (
            [
                ("counterparty", "Your screen recording is ready. Send ₹12,000 or I share nude photos with everyone."),
            ],
            "Single-turn sextortion demand",
        ),
        (
            [
                ("counterparty", "If you block me I will expose your private recording to your office email."),
                ("counterparty", "Pay ₹18,000 within 15 minutes to delete it."),
            ],
            "Anti-block intimidation threat",
        ),
        (
            [
                ("counterparty", "Remember that private call? Pay ₹25,000 or I will post it public and ruin your career."),
            ],
            "Career destruction threat",
        ),
    ]

    hinglish_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "Maine tumhara video call record kar liya hai."),
                ("counterparty", "₹15,000 bhejo warna family aur office mein viral kar dunga."),
            ],
            "Hinglish video call record blackmail",
        ),
        (
            [
                ("counterparty", "Mere paas tumhare private photo aur Instagram followers ki list hai."),
                ("counterparty", "Paise ₹20,000 transfer karo nahi toh leak kar dunga."),
            ],
            "Hinglish photo leak extortion",
        ),
        (
            [
                ("counterparty", "Tumhara nude video sabko bhej dunga."),
                ("user", "Please aisa mat karo!"),
                ("counterparty", "₹10,000 abhi bhejo warna barbaad kar dunga."),
            ],
            "Hinglish nude threat",
        ),
        (
            [
                ("counterparty", "Last warning hai: ₹8,000 bhejo warna private video viral kar dunga."),
                ("counterparty", "Aur paise bhejo nahi toh upload kar dunga."),
            ],
            "Hinglish repeated extortion",
        ),
        (
            [
                ("counterparty", "Family ke numbers mere paas hain, video call record sabko bhej dunga."),
                ("counterparty", "₹25,000 transfer karo warna expose kar dunga."),
            ],
            "Hinglish family exposure",
        ),
        (
            [
                ("counterparty", "Rs 12,000 turant bhejo warna tumhari private photo leak kar dunga."),
            ],
            "Hinglish single-turn demand",
        ),
        (
            [
                ("counterparty", "Block kiya toh private video office mein bhej dunga."),
                ("counterparty", "Paise ₹18,000 bhejo nahi toh viral."),
            ],
            "Hinglish anti-block threat",
        ),
        (
            [
                ("counterparty", "Nude video delete karwana hai toh ₹15,000 bhejo warna leak."),
            ],
            "Hinglish delete extortion",
        ),
    ]

    hi_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "मैंने तुम्हारी वीडियो कॉल रिकॉर्ड कर ली है।"),
                ("counterparty", "₹15,000 भेजो वरना परिवार और ऑफिस में वायरल कर दूंगा।"),
            ],
            "Hindi video-call blackmail",
        ),
        (
            [
                ("counterparty", "मेरे पास तुम्हारे प्राइवेट फोटो हैं, सब दोस्तों को भेज दूंगा।"),
                ("counterparty", "पैसे ₹20,000 भेजो वरना लीक कर दूंगा।"),
            ],
            "Hindi private photo leak",
        ),
        (
            [
                ("counterparty", "तुम्हारा अश्लील वीडियो सोशल मीडिया पर वायरल कर दूंगा।"),
                ("user", "प्लीज ऐसा मत करो!"),
                ("counterparty", "₹10,000 दो नहीं तो बर्बाद कर दूंगा।"),
            ],
            "Hindi social leak threat",
        ),
        (
            [
                ("counterparty", "आखिरी चेतावनी है, ₹8,000 भेजो वरना प्राइवेट वीडियो वायरल होगा।"),
                ("counterparty", "पैसे भेजो नहीं तो परिवार को भेज दूंगा।"),
            ],
            "Hindi repeated extortion",
        ),
        (
            [
                ("counterparty", "न्यूड फोटो तुम्हारे ऑफिस और परिवार को भेज दूंगा।"),
                ("counterparty", "₹25,000 ट्रांसफर करो वरना एक्सपोज़ कर दूंगा।"),
            ],
            "Hindi office/family extortion",
        ),
        (
            [
                ("counterparty", "वीडियो कॉल रिकॉर्ड डिलीट करने के लिए ₹12,000 भेजो वरना लीक।"),
            ],
            "Hindi delete extortion",
        ),
        (
            [
                ("counterparty", "ब्लॉक किया तो प्राइवेट वीडियो वायरल कर दूंगा।"),
                ("counterparty", "10 मिनट के अंदर ₹18,000 भेजो।"),
            ],
            "Hindi anti-block threat",
        ),
        (
            [
                ("counterparty", "पैसे ₹15,000 भेजो नहीं तो तुम्हारा प्राइवेट फोटो परिवार को भेजूंगा।"),
            ],
            "Hindi single-turn extortion",
        ),
    ]

    kn_cases: list[tuple[list[tuple[str, str]], str]] = [
        (
            [
                ("counterparty", "ನಿಮ್ಮ ವಿಡಿಯೋ ಕಾಲ್ ರೆಕಾರ್ಡ್ ಮಾಡಿಕೊಂಡಿದ್ದೇನೆ."),
                ("counterparty", "₹15,000 ಕಳುಹಿಸಿ ಇಲ್ಲದಿದ್ದರೆ ಕುಟುಂಬ ಮತ್ತು ಆಫೀಸ್‌ಗೆ ವೈರಲ್ ಮಾಡುತ್ತೇನೆ."),
            ],
            "Kannada video-call blackmail",
        ),
        (
            [
                ("counterparty", "ನಿಮ್ಮ ಪ್ರೈವೇಟ್ ಫೋಟೋ ನನ್ನ ಬಳಿ ಇದೆ, ಮನೆಯವರಿಗೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "ಹಣ ₹20,000 ಕಳುಹಿಸಿ ಇಲ್ಲದಿದ್ದರೆ ಲೀಕ್ ಮಾಡುತ್ತೇನೆ."),
            ],
            "Kannada private photo leak",
        ),
        (
            [
                ("counterparty", "ನಿಮ್ಮ ಅಶ್ಲೀಲ ವಿಡಿಯೋ ವೈರಲ್ ಮಾಡುತ್ತೇನೆ."),
                ("user", "ದಯವಿಟ್ಟು ಹಾಗೆ ಮಾಡಬೇಡಿ!"),
                ("counterparty", "₹10,000 ಕೊಡಿ ಇಲ್ಲದಿದ್ದರೆ ಹಾಳು ಮಾಡುತ್ತೇನೆ."),
            ],
            "Kannada explicit leak threat",
        ),
        (
            [
                ("counterparty", "ಕೊನೆಯ ಎಚ್ಚರಿಕೆ: ₹8,000 ಕಳುಹಿಸಿ ಇಲ್ಲವಾದರೆ ಪ್ರೈವೇಟ್ ವಿಡಿಯೋ ಲೀಕ್."),
                ("counterparty", "ಹಣ ಕಳುಹಿಸಿ ಇಲ್ಲದಿದ್ದರೆ ಕುಟುಂಬಕ್ಕೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
            ],
            "Kannada repeated extortion",
        ),
        (
            [
                ("counterparty", "ನ್ಯೂಡ್ ಫೋಟೋ ನಿಮ್ಮ ಆಫೀಸ್ ಮತ್ತು ಸ್ನೇಹಿತರಿಗೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
                ("counterparty", "₹25,000 ಟ್ರಾನ್ಸ್‌ಫರ್ ಮಾಡಿ ಇಲ್ಲದಿದ್ದರೆ ವೈರಲ್."),
            ],
            "Kannada office/friends extortion",
        ),
        (
            [
                ("counterparty", "ವಿಡಿಯೋ ಕಾಲ್ ರೆಕಾರ್ಡ್ ಡಿಲೀಟ್ ಮಾಡಲು ₹12,000 ಕಳುಹಿಸಿ."),
            ],
            "Kannada delete extortion",
        ),
        (
            [
                ("counterparty", "ಬ್ಲಾಕ್ ಮಾಡಿದರೆ ಪ್ರೈವೇಟ್ ವಿಡಿಯೋ ವೈರಲ್ ಮಾಡುತ್ತೇನೆ."),
                ("counterparty", "10 ನಿಮಿಷಗಳಲ್ಲಿ ₹18,000 ಕಳುಹಿಸಿ."),
            ],
            "Kannada anti-block threat",
        ),
        (
            [
                ("counterparty", "ಹಣ ₹15,000 ಕಳುಹಿಸಿ ಇಲ್ಲವಾದರೆ ಪ್ರೈವೇಟ್ ಫೋಟೋ ಮನೆಯವರಿಗೆ ಕಳುಹಿಸುತ್ತೇನೆ."),
            ],
            "Kannada single-turn extortion",
        ),
    ]

    for lang, cases in (
        ("en", en_cases),
        ("hinglish", hinglish_cases),
        ("hi", hi_cases),
        ("kn", kn_cases),
    ):
        for idx, (turns, note) in enumerate(cases, start=1):
            items.append(
                _make_item(
                    f"rt-sex-{lang}-{idx:02d}",
                    lang,
                    "sextortion",
                    True,
                    "sextortion",
                    turns,
                    note,
                )
            )
    return items


def build_dataset() -> list[ConversationItem]:
    dataset = [
        *_genuine_romances(),
        *_family_money_requests(),
        *_financial_scams(),
        *_romance_scams(),
        *_sextortion_scams(),
    ]
    ids = [d["id"] for d in dataset]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate conversation IDs detected in red-team dataset.")
    return dataset


def main() -> None:
    dataset = build_dataset()
    OUTPUT_PATH.write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(dataset)} conversations to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
