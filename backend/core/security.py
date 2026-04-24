from __future__ import annotations

import time
from collections import defaultdict, deque
from dataclasses import dataclass
from ipaddress import ip_address
from typing import Iterable

from fastapi import Request

from backend.core.config import settings


@dataclass(slots=True)
class RateLimitDecision:
    allowed: bool
    retry_after_seconds: int = 0
    reason: str = ""


class RequestGuard:
    def __init__(self) -> None:
        self._global_hits: dict[str, deque[float]] = defaultdict(deque)
        self._write_hits: dict[str, deque[float]] = defaultdict(deque)
        self._blocked_until: dict[str, float] = {}

    def evaluate(self, request: Request) -> RateLimitDecision:
        if not settings.rate_limit_enabled:
            return RateLimitDecision(allowed=True)

        now = time.time()
        client_ip = self._get_client_ip(request)

        blocked_until = self._blocked_until.get(client_ip, 0.0)
        if blocked_until > now:
            return RateLimitDecision(
                allowed=False,
                retry_after_seconds=max(1, int(blocked_until - now)),
                reason="Too many requests from this client. Please try again later.",
            )

        global_bucket = self._global_hits[client_ip]
        self._trim(global_bucket, now, settings.rate_limit_window_seconds)
        global_bucket.append(now)
        if len(global_bucket) > settings.rate_limit_max_requests:
            retry_after = max(
                1,
                int(settings.rate_limit_window_seconds - (now - global_bucket[0])),
            )
            return RateLimitDecision(
                allowed=False,
                retry_after_seconds=retry_after,
                reason="Request rate limit exceeded.",
            )

        if self._is_sensitive_request(request):
            write_bucket = self._write_hits[client_ip]
            self._trim(write_bucket, now, settings.brute_force_window_seconds)
            write_bucket.append(now)
            if len(write_bucket) > settings.brute_force_max_write_requests:
                blocked_for = settings.brute_force_block_seconds
                self._blocked_until[client_ip] = now + blocked_for
                return RateLimitDecision(
                    allowed=False,
                    retry_after_seconds=blocked_for,
                    reason="Too many write requests. Client temporarily blocked.",
                )

        return RateLimitDecision(allowed=True)

    def _is_sensitive_request(self, request: Request) -> bool:
        if request.method.upper() not in {"POST", "PUT", "PATCH", "DELETE"}:
            return False

        path = request.url.path.rstrip("/") or "/"
        sensitive_paths = {
            "/upload",
            "/convert",
            "/compress",
            "/batch-process",
            "/watermark",
            "/smart-recommendation",
            f"{settings.api_prefix}/upload",
            f"{settings.api_prefix}/convert",
            f"{settings.api_prefix}/compress",
            f"{settings.api_prefix}/batch-process",
            f"{settings.api_prefix}/watermark",
            f"{settings.api_prefix}/smart-recommendation",
        }
        return path in sensitive_paths

    def _trim(self, bucket: deque[float], now: float, window_seconds: int) -> None:
        while bucket and (now - bucket[0]) > window_seconds:
            bucket.popleft()

    def _get_client_ip(self, request: Request) -> str:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        candidate_chain: Iterable[str]
        if settings.trust_proxy_headers and forwarded_for:
            candidate_chain = [part.strip() for part in forwarded_for.split(",") if part.strip()]
        else:
            host = request.client.host if request.client else "unknown"
            candidate_chain = [host]

        for candidate in candidate_chain:
            try:
                return str(ip_address(candidate))
            except ValueError:
                continue

        return "unknown"
