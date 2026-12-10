import ipaddress
from urllib.parse import urlparse

from app.core.config import settings

BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "metadata"}


def validate_target_url(url: str) -> tuple[bool, str]:
    """Return (allowed, reason). Blocks private/loopback/link-local targets and
    cloud metadata endpoints unless trusted_internal_monitoring is enabled."""
    try:
        parsed = urlparse(url)
    except ValueError:
        return False, "Invalid URL"
    if parsed.scheme not in ("http", "https"):
        return False, "Scheme must be http or https"
    host = parsed.hostname
    if not host:
        return False, "URL has no host"
    host = host.strip("[]").lower()
    if settings.trusted_internal_monitoring:
        return True, ""
    if host in BLOCKED_HOSTNAMES:
        return False, f"Blocked host: {host}"
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        # Not a literal IP: resolve-free heuristic - block obvious private names.
        if host.endswith(".internal") or host.endswith(".local"):
            return False, f"Blocked host: {host}"
        return True, ""
    if ip.is_loopback or ip.is_private or ip.is_link_local or ip.is_reserved:
        return False, f"Blocked private/loopback address: {host}"
    if ip == ipaddress.ip_address("169.254.169.254"):
        return False, "Blocked cloud metadata endpoint"
    return True, ""
