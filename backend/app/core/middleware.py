import hashlib
import json
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, Response

CSRF_COOKIE = "nexus_csrf"
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}
LOGIN_LIMIT = 5
LOGIN_WINDOW = 900
FAILURES: dict[str, list[float]] = {}
IDEMPOTENCY: dict[str, tuple[int, bytes, dict]] = {}
IDEMPOTENCY_TTL = 300


def record_login_failure(key: str) -> None:
    now = time.time()
    bucket = [t for t in FAILURES.get(key, []) if now - t < LOGIN_WINDOW]
    bucket.append(now)
    FAILURES[key] = bucket


def login_locked(key: str) -> bool:
    now = time.time()
    return len([t for t in FAILURES.get(key, []) if now - t < LOGIN_WINDOW]) >= LOGIN_LIMIT


def problem(status: int, title: str, detail: str) -> JSONResponse:
    return JSONResponse(
        {"type": f"https://httpstatuses.com/{status}", "title": title, "status": status, "detail": detail},
        status_code=status,
        media_type="application/problem+json",
    )


class PlatformMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        path = request.url.path
        if path.endswith("/auth/login") and request.method == "POST":
            key = request.client.host if request.client else "unknown"
            if login_locked(key):
                return problem(429, "Too Many Requests", "Login rate limit exceeded; try again later.")

        response = await call_next(request)

        for k, v in SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        response.headers["X-API-Version"] = "v1"

        if (
            request.method in ("POST", "PUT", "PATCH", "DELETE")
            and request.cookies.get("nexus_session")
            and not request.headers.get("X-API-Key")
        ):
            if request.headers.get("X-CSRF-Token") != request.cookies.get(CSRF_COOKIE):
                return problem(403, "Forbidden", "CSRF token missing or mismatched.")

        if request.method == "GET" and path.startswith("/api/") and response.status_code == 200:
            body = b"".join([chunk async for chunk in response.body_iterator])
            etag = f'W/"{hashlib.sha1(body).hexdigest()}"'
            response.headers["ETag"] = etag
            if request.headers.get("If-None-Match") == etag:
                return Response(status_code=304, headers={"ETag": etag})
            fields = request.query_params.get("fields")
            if fields:
                keep = {f.strip() for f in fields.split(",") if f.strip()}
                try:
                    data = json.loads(body)
                    data = _filter(data, keep)
                    body = json.dumps(data).encode()
                except ValueError:
                    pass
            response.headers["Content-Length"] = str(len(body))
            return Response(content=body, status_code=200, headers=dict(response.headers), media_type=response.media_type)

        if request.method == "POST" and path.startswith("/api/") and request.headers.get("Idempotency-Key"):
            key = request.headers["Idempotency-Key"]
            now = time.time()
            for k, (status, body, headers) in list(IDEMPOTENCY.items()):
                if now - headers.get("_t", now) > IDEMPOTENCY_TTL:
                    IDEMPOTENCY.pop(k, None)
            if key in IDEMPOTENCY:
                status, body, headers = IDEMPOTENCY[key]
                headers.pop("_t", None)
                return Response(content=body, status_code=status, headers=headers, media_type="application/json")
            body = b"".join([chunk async for chunk in response.body_iterator])
            IDEMPOTENCY[key] = (
                response.status_code,
                body,
                {**dict(response.headers), "_t": now},
            )
            return Response(content=body, status_code=response.status_code, headers=dict(response.headers))

        return response


def _filter(data, keep):
    if isinstance(data, list):
        return [_filter(item, keep) for item in data]
    if isinstance(data, dict):
        return {k: v for k, v in data.items() if k in keep or k in ("items", "total", "page", "page_size", "pages")}
    return data
