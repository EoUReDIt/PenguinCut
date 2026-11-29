"""제안 0004: /api/queue/* 접근 제어 테스트."""
import pytest
from httpx import ASGITransport, AsyncClient

from app.api.queue_auth import EnqueueRateLimiter, enqueue_rate_limiter, parse_origins
from app.config.settings import settings
from app.main import app

ORIGIN = "https://penguincut.example.com"
SECRET = "unit-test-queue-secret"
VIDEO_JOB = {"videoName": "a.mp4", "videoDuration": 5.0, "frames": [], "locale": "ko"}


@pytest.fixture(autouse=True)
def queue_auth_settings(monkeypatch):
    monkeypatch.setattr(settings, "QUEUE_SECRET", SECRET)
    monkeypatch.setattr(settings, "QUEUE_ALLOWED_ORIGINS", f"{ORIGIN}/, http://localhost:5173")
    monkeypatch.setattr(settings, "QUEUE_ENQUEUE_RATE_LIMIT", 3)
    monkeypatch.setattr(settings, "QUEUE_REDIS_EXEC_ENABLED", False)
    enqueue_rate_limiter.reset()
    yield
    enqueue_rate_limiter.reset()


def _client(headers=None):
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=headers or {})


@pytest.mark.asyncio
async def test_no_credentials_is_401():
    async with _client() as ac:
        assert (await ac.get("/api/queue/stats")).status_code == 401
        assert (await ac.post("/api/queue/video/analyze", json=VIDEO_JOB)).status_code == 401
        assert (await ac.get("/api/queue/jobs/nope")).status_code == 401


@pytest.mark.asyncio
async def test_unknown_origin_and_wrong_secret_are_401():
    async with _client({"Origin": "https://evil.example"}) as ac:
        assert (await ac.get("/api/queue/stats")).status_code == 401
    async with _client({"Authorization": "Bearer wrong"}) as ac:
        assert (await ac.get("/api/queue/stats")).status_code == 401


@pytest.mark.asyncio
async def test_unconfigured_is_fail_closed(monkeypatch):
    monkeypatch.setattr(settings, "QUEUE_SECRET", "")
    monkeypatch.setattr(settings, "QUEUE_ALLOWED_ORIGINS", "")
    async with _client({"Authorization": "Bearer ", "Origin": ORIGIN}) as ac:
        assert (await ac.get("/api/queue/stats")).status_code == 401


@pytest.mark.asyncio
async def test_allowed_origin_passes_case_and_slash_insensitive():
    async with _client({"Origin": "HTTPS://PenguinCut.example.com"}) as ac:
        res = await ac.post("/api/queue/video/analyze", json=VIDEO_JOB)
        assert res.status_code == 200
        job_id = res.json()["job_id"]
        assert (await ac.get(f"/api/queue/jobs/{job_id}")).status_code == 200


@pytest.mark.asyncio
async def test_origin_enqueue_is_rate_limited_per_ip_but_polling_is_not():
    async with _client({"Origin": ORIGIN, "X-Forwarded-For": "203.0.113.9"}) as ac:
        ids = []
        for _ in range(3):
            res = await ac.post("/api/queue/video/analyze", json=VIDEO_JOB)
            assert res.status_code == 200
            ids.append(res.json()["job_id"])
        over = await ac.post("/api/queue/jobs", json={"job_type": "echo"})
        assert over.status_code == 429
        assert int(over.headers["retry-after"]) >= 1
        for _ in range(5):
            assert (await ac.get(f"/api/queue/jobs/{ids[0]}")).status_code == 200
    # 다른 IP는 영향 없음
    async with _client({"Origin": ORIGIN, "X-Forwarded-For": "198.51.100.4"}) as ac:
        assert (await ac.post("/api/queue/video/analyze", json=VIDEO_JOB)).status_code == 200


@pytest.mark.asyncio
async def test_secret_bypasses_rate_limit():
    async with _client({"Authorization": f"Bearer {SECRET}", "X-Forwarded-For": "203.0.113.9"}) as ac:
        for _ in range(5):
            assert (await ac.post("/api/queue/jobs", json={"job_type": "echo"})).status_code == 200


@pytest.mark.asyncio
async def test_redis_exec_off_by_default_and_secret_only(monkeypatch):
    body = {"command": "get", "key": "k"}
    async with _client({"Authorization": f"Bearer {SECRET}"}) as ac:
        assert (await ac.post("/api/queue/redis/exec", json=body)).status_code == 404
    monkeypatch.setattr(settings, "QUEUE_REDIS_EXEC_ENABLED", True)
    async with _client({"Origin": ORIGIN}) as ac:
        assert (await ac.post("/api/queue/redis/exec", json=body)).status_code == 401
    async with _client({"Authorization": f"Bearer {SECRET}"}) as ac:
        assert (await ac.post("/api/queue/redis/exec", json=body)).status_code == 200


@pytest.mark.asyncio
async def test_health_stays_public():
    async with _client() as ac:
        assert (await ac.get("/health")).status_code == 200


def test_rate_limiter_window_and_retry_after():
    rl = EnqueueRateLimiter()
    assert rl.hit("ip", 2, now=0.0) is None
    assert rl.hit("ip", 2, now=1.0) is None
    retry = rl.hit("ip", 2, now=10.0)
    assert retry is not None and 49.0 <= retry <= 51.0
    assert rl.hit("ip", 2, now=60.5) is None  # 첫 요청이 창 밖으로
    assert rl.hit("other", 0, now=0.0) is None  # 0 = 제한 없음


def test_rate_limiter_evicts_when_full():
    rl = EnqueueRateLimiter(max_keys=2)
    rl.hit("a", 5, now=0.0)
    rl.hit("b", 5, now=0.0)
    assert rl.hit("c", 5, now=100.0) is None
    assert len(rl._hits) <= 2


def test_parse_origins():
    assert parse_origins(" https://A.com/ ,,http://b.com") == {"https://a.com", "http://b.com"}
