import io

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_health():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/health")
    assert res.status_code == 200
    assert res.json()["data"]["status"] == "ok"


@pytest.mark.asyncio
async def test_metadata_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/metadata", files={"file": ("clip.mp4", io.BytesIO(b"\x00" * 1024), "video/mp4")})
    assert res.status_code == 200
    assert res.json()["width"] > 0


@pytest.mark.asyncio
async def test_job_idempotent_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        body = {"assetId": "a1", "idempotencyKey": "api-key", "type": "TRANSCODE"}
        r1 = await ac.post("/jobs", json=body)
        r2 = await ac.post("/jobs", json=body)
    assert r1.status_code == 200
    assert r1.json()["jobId"] == r2.json()["jobId"]


@pytest.mark.asyncio
async def test_recommendations_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/recommendations", json={"userId": "u1", "limit": 3})
    assert res.status_code == 200
    assert res.json()["strategy"] in {"fallback_new_user", "personalized", "fallback_cold_start"}


@pytest.mark.asyncio
async def test_recommendations_endpoint_with_real_catalog():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/recommendations", json={
            "userId": "u1",
            "limit": 2,
            "catalog": [
                {"contentId": "c1", "genre": "Sci-Fi", "popularity": 0.9},
                {"contentId": "c2", "genre": "Drama", "popularity": 0.6},
            ],
            "history": [{"genre": "Sci-Fi", "completed": True}],
        })
    assert res.status_code == 200
    data = res.json()
    assert data["strategy"] == "personalized"
    assert data["items"][0]["contentId"] == "c1"
    assert len(data["items"]) == 2


@pytest.mark.asyncio
async def test_recommendations_endpoint_empty_catalog():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/recommendations", json={
            "userId": "u1",
            "limit": 5,
            "catalog": [],
            "history": [],
        })
    assert res.status_code == 200
    data = res.json()
    assert data["strategy"] == "fallback_cold_start"
    assert data["items"] == []


@pytest.mark.asyncio
async def test_invalid_recommendation_payload():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/recommendations", json={"userId": "", "limit": 0})
    assert res.status_code == 422