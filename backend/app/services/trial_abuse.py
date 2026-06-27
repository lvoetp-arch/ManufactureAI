"""
Trial abuse prevention service.

Responsibilities:
- Maintain a blocklist of disposable / one-time email domains
- Check trial_records table: same email can only trial once (HTTP 409)
- Log IP for audit; no IP rate-limit enforcement here (reserved for future)
"""

from fastapi import HTTPException, Request

from app.core.database import supabase

# ---------------------------------------------------------------------------
# Disposable email domain blocklist
# Top offenders from disposable-email-domains open list (abridged, easy to extend)
# ---------------------------------------------------------------------------
DISPOSABLE_DOMAINS: set[str] = {
    # mailnull / trashmail family
    "mailnull.com", "trashmail.com", "trashmail.me", "trashmail.net",
    "trashmail.at", "trashmail.io", "trashmail.org",
    # guerrilla
    "guerrillamail.com", "guerrillamail.net", "guerrillamail.org",
    "guerrillamail.de", "guerrillamail.biz", "guerrillamail.info",
    "spam4.me",
    # yopmail family
    "yopmail.com", "yopmail.fr", "cool.fr.nf", "jetable.fr.nf",
    "nospam.ze.tc", "nomail.xl.cx", "mega.zik.dj", "speed.1s.fr",
    "courriel.fr.nf", "moncourrier.fr.nf", "monemail.fr.nf",
    "monmail.fr.nf",
    # 10minutemail family
    "10minutemail.com", "10minutemail.net", "10minutemail.org",
    "10minutemail.de", "10minutemail.nl", "10minutemail.ru",
    "dispostable.com",
    # mailinator family
    "mailinator.com", "mailinator2.com", "maildrop.cc",
    "mailnesia.com", "mailnull.com", "spamgourmet.com",
    # sharklasers / guerrilla alias
    "sharklasers.com", "guerrillamailblock.com", "grr.la",
    "guerrillamail.info", "spam4.me",
    # throwam / temp-mail
    "throwam.com", "tempmail.com", "temp-mail.org", "tempr.email",
    "discard.email", "spamhereplease.com", "spamthisplease.com",
    "tempinbox.com", "throwam.com",
    # misc popular
    "fakeinbox.com", "mailexpire.com", "spamfree24.org",
    "spamgob.com", "spamhole.com", "spamify.com",
    "spamthis.co.uk", "spamtrap.ro", "spamwc.de",
    "binkmail.com", "bobmail.info", "chammy.info",
    "devnullmail.com", "letthemeatspam.com", "mailin8r.com",
    "nwldx.com", "objectmail.com", "obobbo.com",
    "proxymail.eu.org", "rklips.com", "shortmail.net",
    "sogetthis.com", "spamavert.com", "spamevader.com",
    "spamfighter.cf", "spamgoes.in", "spamhereplease.com",
    "spamkill.info", "spamtroll.net", "spamwanted.com",
    "thankyou2010.com", "thisisnotmyrealemail.com", "throwam.com",
    "trbvm.com", "uggsrock.com", "webemail.me", "xoxy.net",
    "yep.it", "zetmail.com",
    # Taiwan-specific throwaway services seen in abuse logs
    "moakt.com", "mohmal.com", "naver2.com", "tapchi.tk",
}


def _extract_domain(email: str) -> str:
    """Return the lowercased domain portion of an email address."""
    try:
        return email.strip().lower().split("@")[1]
    except IndexError:
        return ""


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def check_disposable_email(email: str) -> None:
    """Raise HTTP 422 if the email domain is on the disposable blocklist."""
    domain = _extract_domain(email)
    if domain in DISPOSABLE_DOMAINS:
        raise HTTPException(
            status_code=422,
            detail="不支援一次性 Email 信箱，請使用真實 Email 地址",
        )


async def check_and_record_trial(email: str, request: Request | None = None) -> None:
    """
    Check whether this email has already used a trial.
    If yes → HTTP 409.
    If no  → insert a record into trial_records.

    Also records the client IP for audit purposes.
    """
    email_lower = email.strip().lower()

    # 1. Check for existing trial record
    existing = (
        supabase.table("trial_records")
        .select("id")
        .eq("email", email_lower)
        .execute()
    )
    if existing.data:
        raise HTTPException(
            status_code=409,
            detail="此 Email 已使用過試用資格，每個 Email 只能試用一次",
        )

    # 2. Resolve client IP (best-effort)
    client_ip: str | None = None
    if request is not None:
        # Respect X-Forwarded-For set by Railway / reverse proxy
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
        elif request.client:
            client_ip = request.client.host

    # 3. Insert trial record
    supabase.table("trial_records").insert(
        {"email": email_lower, "ip": client_ip}
    ).execute()
