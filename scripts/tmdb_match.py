#!/usr/bin/env python3
"""
Stage 1: TMDB poster matching report generator.

Reads all movies from the StreamSphere catalog API and searches TMDB for
matching poster artwork. Produces a review report with match confidence
scores — no downloads, no database changes.

Secrets:
  Reads TMDB_API_KEY from the environment or a local .env file (gitignored).
  Never hardcodes or logs it.
"""

import json
import os
import sys
import time
from datetime import datetime, timezone

import requests

BASE_URL = "http://localhost:4009"
TMDB_SEARCH_URL = "https://api.themoviedb.org/3/search/movie"
TMDB_CONFIG_URL = "https://api.themoviedb.org/3/configuration"

# Minimum confidence score to auto-classify as "high_confidence".
HIGH_CONFIDENCE_THRESHOLD = 85
# Below this, we flag as "ambiguous" for manual review.
AMBIGUOUS_THRESHOLD = 60


def load_env_key() -> None:
    """Load TMDB_API_KEY from a local .env file (gitignored)."""
    env_paths = [
        os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env'),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'api', '.env'),
    ]
    for env_path in env_paths:
        if os.path.exists(env_path):
            with open(env_path, encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line.startswith('TMDB_API_KEY='):
                        key = line.split('=', 1)[1].strip().strip('"').strip("'")
                        # Ignore placeholder values.
                        if key and key != 'your_actual_api_key_here':
                            os.environ.setdefault('TMDB_API_KEY', key)


def validate_tmdb_key(api_key: str) -> bool:
    """Validate TMDB API key by calling the configuration endpoint.

    Returns True if valid, False otherwise. Never prints the key.
    """
    try:
        resp = requests.get(
            TMDB_CONFIG_URL,
            params={"api_key": api_key},
            timeout=30,
        )
        return resp.status_code == 200
    except requests.RequestException:
        return False


def load_catalog_snapshot() -> list[dict]:
    """Load catalog from a local snapshot JSON (fallback when API is unavailable)."""
    snapshot_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "catalog_snapshot.json"
    )
    with open(snapshot_path, encoding="utf-8") as f:
        data = json.load(f)
    return data


def fetch_catalog() -> list[dict]:
    """Fetch all catalog movies from the StreamSphere API (paginated).

    Falls back to the local catalog snapshot if the API is unreachable.
    """
    try:
        movies: list[dict] = []
        page = 1
        while True:
            resp = requests.get(
                f"{BASE_URL}/api/catalog", params={"page": page, "limit": 100}, timeout=30
            )
            resp.raise_for_status()
            data = resp.json()["data"]
            movies.extend(data["items"])
            if not data.get("hasNext"):
                break
            page += 1
        return movies
    except requests.RequestException as exc:
        print(
            f"WARNING: API unreachable ({exc}); falling back to catalog snapshot.",
            file=sys.stderr,
        )
        return load_catalog_snapshot()


def tmdb_search(api_key: str, title: str, year: int | None,
                language: str | None, country: str | None) -> dict | None:
    """Search TMDB for a single movie and return the best-scoring candidate."""
    params: dict = {"query": title, "api_key": api_key, "include_adult": "false"}
    if year:
        params["primary_release_year"] = str(year)
    if language:
        params["language"] = language
    if country:
        # TMDB region param uses ISO 3166-1 (e.g., "US", "IN", "JP").
        params["region"] = country

    resp = requests.get(
        TMDB_SEARCH_URL,
        params=params,
        timeout=30,
    )
    if resp.status_code != 200:
        return {"error": f"HTTP {resp.status_code}", "results": []}
    return resp.json()


def score_match(catalog: dict, tmdb: dict) -> tuple[int, str]:
    """
    Score a TMDB result against a catalog movie.

    Returns (score 0-100, reason string).
    """
    score = 0
    reasons: list[str] = []

    cat_title = catalog["title"].strip().lower()
    tmdb_title = tmdb.get("title", "").strip().lower()
    tmdb_original = tmdb.get("original_title", "").strip().lower()

    # Title match (most important)
    if cat_title == tmdb_title:
        score += 40
        reasons.append("exact_title")
    elif cat_title == tmdb_original:
        score += 35
        reasons.append("exact_original_title")
    elif tmdb_title in cat_title or cat_title in tmdb_title:
        score += 25
        reasons.append("substring_title")

    # Year match
    cat_year = catalog.get("releaseYear")
    tmdb_date = tmdb.get("release_date")
    tmdb_year = int(tmdb_date[:4]) if tmdb_date else None
    if cat_year and tmdb_year and cat_year == tmdb_year:
        score += 30
        reasons.append("year_match")
    elif cat_year and tmdb_year and abs(cat_year - tmdb_year) <= 1:
        score += 15
        reasons.append("year_close")

    # Language match
    cat_lang = catalog.get("language")
    tmdb_lang = tmdb.get("original_language")
    if cat_lang and tmdb_lang:
        lang_map = {
            "English": "en", "Hindi": "hi", "Telugu": "te", "Tamil": "ta",
            "Malayalam": "ml", "Kannada": "kn", "Spanish": "es",
            "Japanese": "ja", "French": "fr",
        }
        cat_lang_code = lang_map.get(cat_lang, cat_lang[:2].lower())
        if cat_lang_code == tmdb_lang:
            score += 20
            reasons.append("language_match")

    # Country match
    cat_country = catalog.get("country")
    tmdb_origin = tmdb.get("origin_country", [])
    if cat_country and tmdb_origin:
        country_map = {
            "United States": "US", "India": "IN", "Japan": "JP",
            "Spain": "ES", "France": "FR", "United Kingdom": "GB",
        }
        cat_country_code = country_map.get(cat_country, cat_country[:2].upper())
        if cat_country_code in tmdb_origin:
            score += 10
            reasons.append("country_match")

    # Poster availability
    if tmdb.get("poster_path"):
        score += 5
        reasons.append("has_poster")

    reason_str = "; ".join(reasons) if reasons else "no_signal"
    return score, reason_str


def classify(score: int) -> str:
    if score >= HIGH_CONFIDENCE_THRESHOLD:
        return "matched"
    if score >= AMBIGUOUS_THRESHOLD:
        return "ambiguous"
    return "unmatched"


def main() -> None:
    load_env_key()
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    api_key = os.environ.get("TMDB_API_KEY")
    if not api_key:
        print("ERROR: TMDB_API_KEY is not set.", file=sys.stderr)
        print("Add it to .env (gitignored):  TMDB_API_KEY='your-key'", file=sys.stderr)
        print("Or export it:  $env:TMDB_API_KEY='your-key'", file=sys.stderr)
        sys.exit(1)

    if not validate_tmdb_key(api_key):
        print("ERROR: TMDB_API_KEY is invalid or rejected by TMDB API.", file=sys.stderr)
        print("Verify the key in .env (gitignored) and re-run.", file=sys.stderr)
        sys.exit(1)

    print("TMDB API key validated.\n")
    print("Fetching catalog from StreamSphere API...")
    catalog = fetch_catalog()
    print(f"Found {len(catalog)} movies in catalog.\n")

    report: dict = {
        "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "source": "themoviedb.org (TMDB API v3)",
        "total_catalog_movies": len(catalog),
        "thresholds": {
            "high_confidence": HIGH_CONFIDENCE_THRESHOLD,
            "ambiguous": AMBIGUOUS_THRESHOLD,
        },
        "results": [],
    }

    for i, movie in enumerate(catalog, 1):
        title = movie["title"]
        year = movie.get("releaseYear")
        language = movie.get("language")
        country = movie.get("country")

        search = tmdb_search(api_key, title, year, language, country)
        if "error" in search:
            report["results"].append({
                "slug": movie["slug"],
                "title": title,
                "year": year,
                "language": language,
                "country": country,
                "status": "api_error",
                "confidence": 0,
                "tmdb_id": None,
                "tmdb_title": None,
                "poster_path": None,
                "release_date": None,
                "origin_country": None,
                "match_reasons": search["error"],
            })
            print(f"[{i}/{len(catalog)}] {title}: API error — {search['error']}")
            time.sleep(0.25)
            continue

        results = search.get("results", [])
        if not results:
            report["results"].append({
                "slug": movie["slug"],
                "title": title,
                "year": year,
                "language": language,
                "country": country,
                "status": "unmatched",
                "confidence": 0,
                "tmdb_id": None,
                "tmdb_title": None,
                "poster_path": None,
                "release_date": None,
                "origin_country": None,
                "match_reasons": "no_tmdb_results",
            })
            print(f"[{i}/{len(catalog)}] {title}: unmatched (no TMDB results)")
            time.sleep(0.25)
            continue

        # Score all results, pick the best.
        best = None
        for tmdb in results:
            score, reason = score_match(movie, tmdb)
            if best is None or score > best[0]:
                best = (score, reason, tmdb)

        score, reason, tmdb = best
        status = classify(score)

        poster_path = tmdb.get("poster_path")
        release_date = tmdb.get("release_date")
        origin_country = tmdb.get("origin_country", [])

        report["results"].append({
            "slug": movie["slug"],
            "title": title,
            "year": year,
            "language": language,
            "country": country,
            "status": status,
            "confidence": score,
            "tmdb_id": tmdb.get("id"),
            "tmdb_title": tmdb.get("title"),
            "tmdb_original_title": tmdb.get("original_title"),
            "poster_path": poster_path,
            "release_date": release_date,
            "origin_country": origin_country,
            "match_reasons": reason,
            "popularity": tmdb.get("popularity"),
            "vote_average": tmdb.get("vote_average"),
        })
        print(
            f"[{i}/{len(catalog)}] {title}: {status} (score={score}) "
            f"-> TMDB {tmdb.get('id')} '{tmdb.get('title')}' "
            f"poster={'yes' if poster_path else 'no'}"
        )
        time.sleep(0.25)  # Respect TMDB rate limits (~40 req / 10s)

    # Summary counts
    statuses = [r["status"] for r in report["results"]]
    report["summary"] = {
        "matched": statuses.count("matched"),
        "ambiguous": statuses.count("ambiguous"),
        "unmatched": statuses.count("unmatched"),
        "api_errors": statuses.count("api_error"),
    }

    report_path = "scripts/tmdb_match_report.json"
    os.makedirs("scripts", exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print("\n" + "=" * 60)
    print("MATCHING REPORT SUMMARY")
    print("=" * 60)
    print(f"Total catalog movies: {len(catalog)}")
    print(f"Matched (high confidence): {report['summary']['matched']}")
    print(f"Ambiguous (needs review): {report['summary']['ambiguous']}")
    print(f"Unmatched: {report['summary']['unmatched']}")
    print(f"API errors: {report['summary']['api_errors']}")
    print(f"\nFull report written to: {report_path}")
    print("\nNext steps:")
    print("  1. Review scripts/tmdb_match_report.json")
    print("  2. Approve matches (or correct ambiguous ones manually)")
    print("  3. Run the poster download script for approved matches")


if __name__ == "__main__":
    main()
