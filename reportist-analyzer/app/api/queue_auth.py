"""
제안 0004: 분석 대기열(/api/queue/*) 접근 제어.

다음 중 하나면 통과한다.
1. ``Authorization: Bearer <QUEUE_SECRET>`` (QUEUE_SECRET이 비어 있지 않을 때)
2. ``Origin``이 QUEUE_ALLOWED_ORIGINS에 있을 때. 작업 등록은 IP당 분당
   QUEUE_ENQUEUE_RATE_LIMIT회로 제한한다 (초과 시 429).

둘 다 설정되지 않았으면 모든 요청을 401로 막는다 (fail-closed).
``redis/exec``는 QUEUE_REDIS_EXEC_ENABLED가 켜져 있고 시크릿이 있을 때만 쓸 수 있다.
"""
from __future__ import annotations

import hmac
import time
from collections import deque
from dataclasses import dataclass

from fastapi import HTTPException, Request

from app.api.routes.ip import extract_client_ip
from app.config.settings import settings

_WINDOW_SEC = 60.0


def parse_origins(raw: str) -> set[str]:
    return {o.strip().rstrip("/").lower() for o in raw.split(",") if o.strip()}


def _has_valid_secret(request: Request) -> bool:
    secret = settings.QUEUE_SECRET
    if not secret:
        return False
    header = request.headers.get("authorization") or ""
    if not header.startswith("Bearer "):
        return False
    return hmac.compare_digest(header[7:].encode(), secret.encode())


def _allowed_origin(request: Request) -> bool:
    origin = (request.headers.get("origin") or "").strip().rstrip("/").lower()
    return bool(origin) and origin in parse_origins(settings.QUEUE_ALLOWED_ORIGINS)


@dataclass
class EnqueueRateLimiter:
    """IP별 고정 길이(60초) 슬라이딩 윈도우. 메모리 내 (Space 재시작 시 초기화)."""

    max_keys: int = 10_000

    def __post_init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}

    def hit(self, key: str, limit: int, now: float | None = None) -> float | None:
        """허용이면 None, 초과면 다시 시도할 때까지 남은 초를 돌려준다."""
        if limit <= 0:
            return None
        now = time.monotonic() if now is None else now
        q = self._hits.get(key)
        if q is None:
            if len(self._hits) >= self.max_keys:
                self._evict(now)
            q = self._hits[key] = deque()
        while q and now - q[0] >= _WINDOW_SEC:
            q.popleft()
        if len(q) >= limit:
            return max(1.0, _WINDOW_SEC - (now - q[0]))
        q.append(now)
        return None

    def _evict(self, now: float) -> None:
        stale = [k for k, q in self._hits.items() if not q or now - q[-1] >= _WINDOW_SEC]
        for k in stale:
            del self._hits[k]
        if len(self._hits) >= self.max_keys:
            self._hits.clear()

    def reset(self) -> None:
        self._hits.clear()


enqueue_rate_limiter = EnqueueRateLimiter()


async def require_queue_access(request: Request) -> str:
    """대기열 라우트 공통 의존성. 통과 방식("secret" | "origin")을 돌려준다."""
    if _has_valid_secret(request):
        return "secret"
    if _allowed_origin(request):
        return "origin"
    raise HTTPException(status_code=401, detail="queue access denied")


async def limit_enqueue(request: Request) -> None:
    """작업 등록 라우트 전용: Origin으로 들어온 요청만 IP당 분당 횟수를 제한한다."""
    if _has_valid_secret(request):
        return
    retry = enqueue_rate_limiter.hit(extract_client_ip(request), settings.QUEUE_ENQUEUE_RATE_LIMIT)
    if retry is not None:
        raise HTTPException(
            status_code=429,
            detail="too many queue jobs, retry later",
            headers={"Retry-After": str(int(retry + 0.999))},
        )


async def require_redis_exec(request: Request) -> None:
    """redis/exec: 플래그가 꺼져 있으면 404, 켜져 있어도 시크릿만 허용."""
    if not settings.QUEUE_REDIS_EXEC_ENABLED:
        raise HTTPException(status_code=404, detail="Not Found")
    if not _has_valid_secret(request):
        raise HTTPException(status_code=401, detail="queue secret required")
