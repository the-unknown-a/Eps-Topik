#!/usr/bin/env python3
"""
EPS-TOPIK Master — Automated Neural Audio Builder
Generates natural female Korean MP3s (ko-KR-SunHiNeural) for:
  1. All vocabulary words in data/chXX.json -> audio/words/<sha1_16>.mp3
  2. Full sentences in data/culture/chXX.json -> audio/culture/chXX_sNN.mp3
  3. Index manifest -> audio/manifest.json (so the web app knows instantly
     which files exist without 404 requests, and falls back smoothly for brand-new words)
"""

import asyncio
import glob
import hashlib
import json
import os
import re
from pathlib import Path

import edge_tts

VOICE = "ko-KR-SunHiNeural"
WORDS_DIR = Path("audio/words")
CULTURE_DIR = Path("audio/culture")
MANIFEST_PATH = Path("audio/manifest.json")

# Concurrency limit to respect Microsoft TTS endpoint cleanly
MAX_CONCURRENCY = 4


def clean_korean_text(text: str) -> str:
    if not text:
        return ""
    # Strip parenthetical notes like "(하다)" or "(English)"
    cleaned = re.sub(r"\s*\([^)]*\)", "", str(text)).strip()
    return cleaned or str(text).strip()


def word_hash(text: str) -> str:
    # Deterministic 16-char SHA-1 hex filename (safe across all OS/URLs)
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def split_sentences(paragraph: str) -> list[str]:
    # Matches exact sentence splitting logic used in index.html renderCultureView
    parts = re.findall(r'[^.!?]+[.!?]+[\"\u201d\u2019\']?|[^.!?]+$', paragraph)
    return [p.strip() for p in parts if p and p.strip()]


async def synthesize_one(sem: asyncio.Semaphore, text: str, out_path: Path, retries: int = 3) -> bool:
    if out_path.exists() and out_path.stat().st_size > 250:
        return True

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".tmp.mp3")

    async with sem:
        for attempt in range(1, retries + 1):
            try:
                communicate = edge_tts.Communicate(text=text, voice=VOICE, rate="-8%")
                await communicate.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 250:
                    tmp_path.replace(out_path)
                    return True
            except Exception as exc:
                print(f"[Warn] Attempt {attempt}/{retries} failed for {out_path.name}: {exc}")
                await asyncio.sleep(1.2 * attempt)
            finally:
                if tmp_path.exists():
                    try:
                        tmp_path.unlink()
                    except OSError:
                        pass
    return False


async def main() -> None:
    WORDS_DIR.mkdir(parents=True, exist_ok=True)
    CULTURE_DIR.mkdir(parents=True, exist_ok=True)

    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    tasks = []

    # 1. Collect all unique Korean vocabulary words across data/ch*.json
    unique_words: dict[str, str] = {}
    for ch_file in sorted(glob.glob("data/ch*.json")):
        try:
            with open(ch_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            for item in data.get("words", []):
                raw_ko = item.get("ko", "")
                clean_ko = clean_korean_text(raw_ko)
                if clean_ko:
                    h = word_hash(clean_ko)
                    unique_words[clean_ko] = h
        except Exception as e:
            print(f"[Skip] Could not read {ch_file}: {e}")

    print(f"Found {len(unique_words)} unique vocabulary entries.")
    for clean_ko, h in unique_words.items():
        out_mp3 = WORDS_DIR / f"{h}.mp3"
        tasks.append((clean_ko, out_mp3))

    # 2. Collect all full sentences from data/culture/ch*.json
    culture_entries: dict[str, str] = {}
    for cult_file in sorted(glob.glob("data/culture/ch*.json")):
        stem = Path(cult_file).stem  # e.g., ch01
        try:
            with open(cult_file, "r", encoding="utf-8") as f:
                cdata = json.load(f)

            sentences: list[str] = []
            title_ko = (cdata.get("title_ko") or "").strip()
            if title_ko:
                sentences.append(title_ko)

            for para in cdata.get("paragraphs", []):
                sentences.extend(split_sentences(para))

            for idx, sent in enumerate(sentences):
                rel_key = f"{stem}_s{idx:02d}"
                out_mp3 = CULTURE_DIR / f"{rel_key}.mp3"
                culture_entries[rel_key] = sent
                tasks.append((sent, out_mp3))
        except Exception as e:
            print(f"[Skip] Could not read {cult_file}: {e}")

    print(f"Found {len(culture_entries)} culture sentences.")
    print(f"Processing {len(tasks)} total audio targets with {VOICE}...")

    results = await asyncio.gather(
        *(synthesize_one(sem, text, out_path) for text, out_path in tasks)
    )

    ready_words = {
        clean_ko: f"audio/words/{h}.mp3"
        for clean_ko, h in unique_words.items()
        if (WORDS_DIR / f"{h}.mp3").exists()
    }
    ready_culture = {
        rel_key: f"audio/culture/{rel_key}.mp3"
        for rel_key in culture_entries
        if (CULTURE_DIR / f"{rel_key}.mp3").exists()
    }

    manifest = {
        "voice": VOICE,
        "wordCount": len(ready_words),
        "cultureSentenceCount": len(ready_culture),
        "words": ready_words,
        "culture": ready_culture,
    }
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, separators=(",", ":"))

    ok_count = sum(1 for r in results if r)
    print(f"Completed: {ok_count}/{len(tasks)} audio files ready. Manifest written to {MANIFEST_PATH}.")


if __name__ == "__main__":
    asyncio.run(main())
