"""Small performance / correctness benchmark (Assessment 05 & 06 evidence).

Runs the recommendation engine over a synthetic catalog + history and reports
throughput, plus a correctness assertion that the personalized strategy beats the
new-user fallback for an engaged user. Run: python -m app.benchmark
"""
from __future__ import annotations

import time

from .recommendations import CatalogEntry, recommend

CATALOG = [CatalogEntry(f"c{i}", genre=["Sci-Fi", "Drama", "Documentary"][i % 3], popularity=(i % 10) / 10) for i in range(500)]
HISTORY = [{"genre": "Sci-Fi", "completed": True} for _ in range(20)]


def main() -> None:
    n = 1000
    start = time.perf_counter()
    for i in range(n):
        recommend(f"user-{i}", CATALOG, HISTORY, limit=10)
    elapsed = time.perf_counter() - start
    throughput = n / elapsed

    engaged = recommend("u", CATALOG, HISTORY, limit=10)
    new_user = recommend("u", CATALOG, [], limit=10)
    assert engaged.strategy == "personalized"
    assert new_user.strategy == "fallback_new_user"
    # Personalized top pick should be a Sci-Fi title (affinity), not pure popularity.
    top = next(c for c in CATALOG if c.contentId == engaged.items[0].contentId)
    assert top.genre == "Sci-Fi"

    print(f"recommendations: {n} in {elapsed*1000:.1f} ms -> {throughput:,.0f} req/s")
    print(f"correctness: personalized top genre = {top.genre} (expected Sci-Fi) OK")


if __name__ == "__main__":
    main()