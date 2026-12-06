#!/usr/bin/env python3
"""
Stage 2: Real Movie Poster Integration.

Downloads approved TMDB poster assets for high-confidence matches, stores them
in local storage, creates MediaAsset records (kind=THUMBNAIL, status=READY),
and updates Content records (posterUrl + thumbnailAssetId).

Also corrects any thumbnailAssetId associations that currently point to SOURCE
assets (should point to THUMBNAIL assets).

No ambiguous matches are accepted. No artwork is fabricated.
"""

import json
import os
import sys
import psycopg2
import requests

REPORT_PATH = "scripts/tmdb_match_report.json"
STORAGE_DIR = "storage"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500"
DB_DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://streamsphere:streamsphere@localhost:5432/streamsphere",
).replace("?schema=public", "")

# Prisma quotes all identifiers (PascalCase tables, camelCase columns).
# All SQL identifiers must be double-quoted.
Q_CONTENT = '"Content"'
Q_MEDIA = '"MediaAsset"'
Q_ID = '"id"'
Q_SLUG = '"slug"'
Q_POSTER_URL = '"posterUrl"'
Q_THUMBNAIL_ASSET_ID = '"thumbnailAssetId"'
Q_CONTENT_ID = '"contentId"'
Q_KIND = '"kind"'
Q_STORAGE_KEY = '"storageKey"'
Q_MIME_TYPE = '"mimeType"'
Q_SIZE_BYTES = '"sizeBytes"'
Q_STATUS = '"status"'


def load_report() -> dict:
    with open(REPORT_PATH, encoding="utf-8") as f:
        return json.load(f)


def download_poster(poster_path: str, dest: str) -> bool:
    """Download a TMDB poster image. Returns True on success."""
    url = f"{TMDB_IMAGE_BASE}{poster_path}"
    try:
        resp = requests.get(url, timeout=30)
        resp.raise_for_status()
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "wb") as f:
            f.write(resp.content)
        return True
    except requests.RequestException as e:
        print(f"  ERROR downloading {poster_path}: {e}", file=sys.stderr)
        return False


def main() -> None:
    report = load_report()
    results = report["results"]

    # Only accept high-confidence matches. Skip ambiguous and unmatched.
    matched = [r for r in results if r["status"] == "matched"]
    ambiguous = [r for r in results if r["status"] == "ambiguous"]
    unmatched = [r for r in results if r["status"] == "unmatched"]

    print(f"High-confidence matches: {len(matched)}")
    print(f"Ambiguous (skipped): {len(ambiguous)}")
    print(f"Unmatched (skipped): {len(unmatched)}")

    if ambiguous:
        print("\nAmbiguous titles NOT accepted (manual review required):")
        for a in ambiguous:
            print(f"  - {a['slug']}: {a['title']} (score={a['confidence']})")

    if unmatched:
        print("\nUnmatched titles NOT accepted:")
        for u in unmatched:
            print(f"  - {u['slug']}: {u['title']}")

    # Connect to DB.
    conn = psycopg2.connect(DB_DSN)
    conn.autocommit = False
    cur = conn.cursor()

    # Check for thumbnailAssetId pointing to SOURCE assets (needs correction).
    cur.execute(
        f"""
        SELECT c.{Q_ID}, c.{Q_SLUG}, c.{Q_THUMBNAIL_ASSET_ID}, a.{Q_KIND}
        FROM {Q_CONTENT} c
        JOIN {Q_MEDIA} a ON a.{Q_ID} = c.{Q_THUMBNAIL_ASSET_ID}
        WHERE a.{Q_KIND} = 'SOURCE'
        """
    )
    bad_links = cur.fetchall()
    if bad_links:
        print(f"\nFound {len(bad_links)} Content records with thumbnailAssetId "
              f"pointing to SOURCE assets — will correct to THUMBNAIL.")
    else:
        print("\nNo incorrect thumbnailAssetId → SOURCE associations found.")

    downloaded = 0
    created_assets = 0
    updated_content = 0
    errors = 0

    for m in matched:
        slug = m["slug"]
        poster_path = m["poster_path"]
        title = m["title"]

        # Get content id by slug.
        cur.execute(
            f"SELECT {Q_ID} FROM {Q_CONTENT} WHERE {Q_SLUG} = %s", (slug,)
        )
        row = cur.fetchone()
        if not row:
            print(f"  SKIP {slug}: no content record found", file=sys.stderr)
            errors += 1
            continue
        content_id = row[0]

        dest = os.path.join(STORAGE_DIR, "media", slug, "thumb.jpg")
        if not download_poster(poster_path, dest):
            errors += 1
            continue

        # Get file size.
        size_bytes = os.path.getsize(dest)

        # Check if a THUMBNAIL asset already exists for this content.
        cur.execute(
            f"SELECT {Q_ID}, {Q_STORAGE_KEY} FROM {Q_MEDIA} "
            f"WHERE {Q_CONTENT_ID} = %s AND {Q_KIND} = 'THUMBNAIL'",
            (content_id,),
        )
        existing = cur.fetchone()

        if existing:
            asset_id, storage_key = existing
            # Ensure storageKey matches the downloaded file path.
            expected_key = f"media/{slug}/thumb.jpg"
            if storage_key != expected_key:
                cur.execute(
                    f"UPDATE {Q_MEDIA} SET {Q_STORAGE_KEY} = %s WHERE {Q_ID} = %s",
                    (expected_key, asset_id),
                )
                storage_key = expected_key
            # Update the existing asset record.
            cur.execute(
                f"UPDATE {Q_MEDIA} SET {Q_STATUS} = 'READY', {Q_MIME_TYPE} = 'image/jpeg', "
                f"{Q_SIZE_BYTES} = %s WHERE {Q_ID} = %s",
                (size_bytes, asset_id),
            )
        else:
            # Create new THUMBNAIL asset.
            storage_key = f"media/{slug}/thumb.jpg"
            cur.execute(
                f"INSERT INTO {Q_MEDIA} ({Q_CONTENT_ID}, {Q_KIND}, {Q_STORAGE_KEY}, {Q_MIME_TYPE}, {Q_SIZE_BYTES}, {Q_STATUS}) "
                f"VALUES (%s, 'THUMBNAIL', %s, 'image/jpeg', %s, 'READY') "
                f"RETURNING {Q_ID}",
                (content_id, storage_key, size_bytes),
            )
            asset_id = cur.fetchone()[0]

        # Update Content: posterUrl + thumbnailAssetId (point to THUMBNAIL, not SOURCE).
        poster_url = f"/api/assets/{storage_key}"
        cur.execute(
            f"UPDATE {Q_CONTENT} SET {Q_POSTER_URL} = %s, {Q_THUMBNAIL_ASSET_ID} = %s WHERE {Q_ID} = %s",
            (poster_url, asset_id, content_id),
        )

        downloaded += 1
        created_assets += 1
        updated_content += 1
        print(f"  OK {slug}: {title} -> {poster_url}")

    # Correct any remaining thumbnailAssetId → SOURCE associations.
    if bad_links:
        print(f"\nCorrecting {len(bad_links)} thumbnailAssetId -> SOURCE associations...")
        for content_id, slug, old_asset_id, kind in bad_links:
            cur.execute(
                f"SELECT {Q_ID} FROM {Q_MEDIA} "
                f"WHERE {Q_CONTENT_ID} = %s AND {Q_KIND} = 'THUMBNAIL' AND {Q_STATUS} = 'READY'",
                (content_id,),
            )
            thumb = cur.fetchone()
            if thumb:
                cur.execute(
                    f"UPDATE {Q_CONTENT} SET {Q_THUMBNAIL_ASSET_ID} = %s WHERE {Q_ID} = %s",
                    (thumb[0], content_id),
                )
                print(f"  FIXED {slug}: thumbnailAssetId now points to THUMBNAIL asset")
            else:
                print(f"  WARN {slug}: no THUMBNAIL asset available to fix source link")

    conn.commit()
    cur.close()
    conn.close()

    print(f"\n{'=' * 60}")
    print("POSTER INTEGRATION SUMMARY")
    print(f"{'=' * 60}")
    print(f"Posters downloaded: {downloaded}/{len(matched)}")
    print(f"MediaAsset records created/updated: {created_assets}")
    print(f"Content records updated: {updated_content}")
    print(f"Errors: {errors}")
    print(f"\nPoster storage: {STORAGE_DIR}/media/<slug>/thumb.jpg")
    print(f"API URL pattern: /api/assets/posters/<slug>.jpg")


if __name__ == "__main__":
    main()
