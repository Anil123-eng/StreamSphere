from app.recommendations import CatalogEntry, recommend, viewing_analytics

CATALOG = [
    CatalogEntry("c1", "Sci-Fi", 0.9),
    CatalogEntry("c2", "Drama", 0.6),
    CatalogEntry("c3", "Documentary", 0.4),
]


def test_new_user_fallback():
    res = recommend("new-user", CATALOG, history=[], limit=2)
    assert res.strategy == "fallback_new_user"
    assert res.items[0].contentId == "c1"  # highest popularity
    assert len(res.items) == 2


def test_personalized_ranking():
    history = [{"genre": "Sci-Fi", "completed": True}, {"genre": "Sci-Fi", "completed": False}]
    res = recommend("u1", CATALOG, history=history, limit=3)
    assert res.strategy == "personalized"
    assert res.items[0].contentId == "c1"  # Sci-Fi affinity wins


def test_cold_start_empty_catalog():
    res = recommend("u1", [], history=[], limit=5)
    assert res.strategy == "fallback_cold_start"
    assert res.items == []


def test_analytics():
    history = [
        {"genre": "Drama", "completed": True},
        {"genre": "Drama", "completed": False},
        {"genre": "Sci-Fi", "completed": True},
    ]
    a = viewing_analytics(history)
    assert a["events"] == 3
    assert a["completions"] == 2
    assert a["top_genres"]["Drama"] == 2
    assert 0.0 <= a["completion_rate"] <= 1.0