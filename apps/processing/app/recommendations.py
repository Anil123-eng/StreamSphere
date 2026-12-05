"""Personalized recommendations + viewing analytics (Assessment 06).

Strategy:
  1. If the user has watch history → score content by genre affinity derived from
     their completed/partial watches (item-based content affinity).
  2. If the user is new (no history) → safe fallback to a popularity prior.
  3. If the catalog is empty → cold-start fallback (empty list).

Pure functions over plain dicts so it is trivially testable and has no DB
coupling. Synthetic watch history is supplied by callers / tests.
"""
from __future__ import annotations

from dataclasses import dataclass

from .schemas import RecommendationItem, RecommendationResponse


@dataclass
class CatalogEntry:
    contentId: str
    genre: str
    popularity: float  # 0..1 prior


def _genre_affinity(history: list[dict]) -> dict[str, float]:
    affinity: dict[str, float] = {}
    for ev in history:
        genre = ev.get("genre")
        if not genre:
            continue
        weight = 1.0 if ev.get("completed") else 0.5
        affinity[genre] = affinity.get(genre, 0.0) + weight
    return affinity


def recommend(
    user_id: str,
    catalog: list[CatalogEntry],
    history: list[dict],
    limit: int = 10,
) -> RecommendationResponse:
    if not catalog:
        return RecommendationResponse(userId=user_id, strategy="fallback_cold_start", items=[])

    affinity = _genre_affinity(history)
    if not affinity:
        # New user → popularity prior (safe fallback).
        ranked = sorted(catalog, key=lambda c: c.popularity, reverse=True)[:limit]
        return RecommendationResponse(
            userId=user_id,
            strategy="fallback_new_user",
            items=[RecommendationItem(contentId=c.contentId, score=round(c.popularity, 4)) for c in ranked],
        )

    scored: list[RecommendationItem] = []
    for c in catalog:
        score = affinity.get(c.genre, 0.0) + 0.1 * c.popularity
        scored.append(RecommendationItem(contentId=c.contentId, score=round(score, 4)))
    scored.sort(key=lambda i: i.score, reverse=True)
    return RecommendationResponse(userId=user_id, strategy="personalized", items=scored[:limit])


def viewing_analytics(history: list[dict]) -> dict:
    total = len(history)
    completed = sum(1 for e in history if e.get("completed"))
    genres: dict[str, int] = {}
    for e in history:
        g = e.get("genre")
        if g:
            genres[g] = genres.get(g, 0) + 1
    return {
        "events": total,
        "completions": completed,
        "completion_rate": round(completed / total, 4) if total else 0.0,
        "top_genres": dict(sorted(genres.items(), key=lambda kv: kv[1], reverse=True)[:5]),
    }