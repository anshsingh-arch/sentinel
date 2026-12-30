"""Async email notification dispatcher for SENTINEL visitor & active-user milestones."""

from __future__ import annotations

import asyncio
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Literal

import httpx

from app.core.config import Settings

logger = logging.getLogger("sentinel.metrics.email")


def _send_smtp_sync(
    host: str,
    port: int,
    user: str,
    password: str,
    sender: str,
    recipient: str,
    subject: str,
    plain_body: str,
    html_body: str,
) -> None:
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = recipient
    msg.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    with smtplib.SMTP(host, port, timeout=10) as server:
        server.starttls()
        if user and password:
            server.login(user, password)
        server.sendmail(sender, [recipient], msg.as_string())


async def send_usage_notification_email(
    settings: Settings,
    *,
    event_kind: Literal["new_visitor", "new_active_user"],
    platform: Literal["web", "mobile"],
    summary: dict[str, int],
) -> bool:
    """Send a concise usage metrics email to the project owner.

    Uses Resend HTTPS API when `RESEND_API_KEY` is configured (recommended on Render),
    otherwise falls back to SMTP STARTTLS when `SMTP_HOST` is configured.
    Never raises to callers so user traffic is never impacted.
    """
    recipient = settings.notify_email_to.strip()
    if not recipient:
        return False

    platform_label = "Web App" if platform == "web" else "Mobile App"
    headline = (
        f"New Active User signed up on {platform_label}"
        if event_kind == "new_active_user"
        else f"New Visitor arrived on {platform_label}"
    )
    subject = (
        f"[SENTINEL] {headline} — "
        f"{summary['total_visitors']} Visitors / {summary['active_users']} Active Users"
    )

    plain_body = (
        f"{headline}\n\n"
        f"SENTINEL Live Metrics (Resume Summary)\n"
        f"--------------------------------------\n"
        f"Total Unique Visitors : {summary['total_visitors']} "
        f"(Web: {summary['web_visitors']} | Mobile: {summary['mobile_visitors']})\n"
        f"Total Active Users    : {summary['active_users']} "
        f"(Web: {summary['web_active_users']} | Mobile: {summary['mobile_active_users']})\n"
    )

    td_l = "padding:12px 14px; border-bottom:1px solid rgba(255,255,255,0.1); color:#b8aa9d;"
    td_r = (
        "padding:12px 14px; border-bottom:1px solid rgba(255,255,255,0.1); "
        "text-align:right; font-weight:700; font-size:18px;"
    )
    sub_l = "padding:10px 14px; color:#b8aa9d; font-size:13px;"
    sub_r = "padding:10px 14px; text-align:right; font-size:13px;"

    html_body = (
        "<div style=\"font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;"
        "background:#0c0907;color:#fbf7f2;padding:24px;border-radius:16px;max-width:520px;\">"
        '<div style="color:#c3d45c;font-size:12px;font-weight:700;letter-spacing:2px;">'
        "SENTINEL LIVE METRICS</div>"
        f'<h2 style="margin:8px 0 16px;color:#ff8c42;font-size:20px;">{headline}</h2>'
        '<table style="width:100%;border-collapse:collapse;background:#19120e;border-radius:12px;">'
        f'<tr><td style="{td_l}">Total Unique Visitors</td>'
        f'<td style="{td_r}color:#fbf7f2;">{summary["total_visitors"]}</td></tr>'
        f'<tr><td style="{sub_l}">Website / Mobile</td>'
        f'<td style="{sub_r}color:#dce6a6;">'
        f"{summary['web_visitors']} Web · {summary['mobile_visitors']} Mobile</td></tr>"
        f'<tr><td style="{td_l}">Active Signed-Up Users</td>'
        f'<td style="{td_r}color:#c3d45c;">{summary["active_users"]}</td></tr>'
        f'<tr><td style="{sub_l}">Website / Mobile</td>'
        f'<td style="{sub_r}color:#ff8c42;">'
        f"{summary['web_active_users']} Web · {summary['mobile_active_users']} Mobile</td></tr>"
        "</table>"
        '<p style="margin-top:16px;font-size:11px;color:#8f8377;">'
        "Privacy-safe anonymous counters (zero PII or chat content).</p></div>"
    )

    # 1. Preferred: Resend HTTPS API (fast, reliable on Render free tier)
    if settings.resend_api_key.strip():
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {settings.resend_api_key.strip()}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": settings.notify_email_from,
                        "to": [recipient],
                        "subject": subject,
                        "text": plain_body,
                        "html": html_body,
                    },
                )
                if resp.status_code in (200, 201, 202):
                    logger.info("Usage metric email sent via Resend (%s, %s)", event_kind, platform)
                    return True
                logger.warning("Resend email API returned status %s", resp.status_code)
                return False
        except Exception as exc:  # noqa: BLE001
            logger.warning("Resend email dispatch failed: %s", type(exc).__name__)
            return False

    # 2. Optional fallback: SMTP STARTTLS (e.g. Gmail App Password)
    if settings.smtp_host.strip():
        try:
            sender = settings.smtp_user.strip() or settings.notify_email_from
            await asyncio.to_thread(
                _send_smtp_sync,
                settings.smtp_host.strip(),
                settings.smtp_port,
                settings.smtp_user.strip(),
                settings.smtp_password,
                sender,
                recipient,
                subject,
                plain_body,
                html_body,
            )
            logger.info("Usage metric email sent via SMTP (%s, %s)", event_kind, platform)
            return True
        except Exception as exc:  # noqa: BLE001
            logger.warning("SMTP email dispatch failed: %s", type(exc).__name__)
            return False

    logger.info(
        "Usage metric recorded (%s, %s, totals=%s) — set RESEND_API_KEY or SMTP_HOST for %s",
        event_kind,
        platform,
        summary,
        recipient,
    )
    return False
