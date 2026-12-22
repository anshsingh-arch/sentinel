# Curated Public APIs Extracted for SENTINEL

Source repository installed at: `C:\Users\hp\.gemini\config\public-apis` (`https://github.com/public-apis/public-apis`).

## 1. Actively Integrated in SENTINEL (`backend/app/ai/threat_intel.py`)

Exposed via `POST /api/v1/knowledge/check-indicator` (toggle live outbound queries with `ENABLE_EXTERNAL_THREAT_INTEL=true`):

| API | Category | Auth | HTTPS | Purpose in SENTINEL |
| :--- | :--- | :---: | :---: | :--- |
| **URLhaus (`abuse.ch`)** | Anti-Malware / Security | No | Yes | Real-time phishing & malware URL/host reputation lookups (`https://urlhaus-api.abuse.ch/v1/`) |
| **Shodan InternetDB** | Security | No | Yes | Instant IP reputation: open ports, compromised/VPN tags, and known CVEs (`https://internetdb.shodan.io/{ip}`) |

## 2. High-Value Optional Upgrades (Ready for API-Key Configuration)

| API | Category | Auth | HTTPS | Recommended Use Case |
| :--- | :--- | :---: | :---: | :--- |
| **Google Safe Browsing** | Anti-Malware | `apiKey` | Yes | Secondary phishing/social-engineering URL flagging (`GOOGLE_SAFE_BROWSING_API_KEY`) |
| **VirusTotal** | Anti-Malware | `apiKey` | Yes | Multi-engine URL & file hash reputation (`VIRUSTOTAL_API_KEY`) |
| **AbuseIPDB** | Anti-Malware | `apiKey` | Yes | Abusive IP & domain reputation scoring |
| **Bewary** | Anti-Malware | `apiKey` | Yes | Scam checks across links, phone numbers, emails, crypto wallets, and IBANs |
| **Who Got Hacked** | Security | No | Yes | Domain breach awareness lookups |
| **VPNDetection** | Security | No | Yes | Detects VPN/proxy infrastructure on suspicious IPs |
