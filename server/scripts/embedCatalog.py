#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "sentence-transformers>=3.0.0",
#   "numpy>=1.26.0",
# ]
# ///
"""
Offline dense embedding pipeline for MovieMatch v2.

Reads catalog.meta.json, constructs the structured rich text document for each
film, encodes with a compact 384-dim sentence-transformer model
(default: sentence-transformers/all-MiniLM-L6-v2, or BAAI/bge-small-en-v1.5),
L2-normalizes every vector, and writes a flat little-endian Float32 binary
buffer to catalog.vec.bin while updating catalog.meta.json's model/dim metadata.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

# Avoid sporadic HF Xet CAS reconstruction failures on unauthenticated downloads.
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

import numpy as np
from sentence_transformers import SentenceTransformer

LANGUAGE_NAMES = {
    "en": "English",
    "fr": "French",
    "ja": "Japanese",
    "ko": "Korean",
    "es": "Spanish",
    "it": "Italian",
    "de": "German",
    "zh": "Chinese",
    "cn": "Cantonese",
    "hi": "Hindi",
    "pt": "Portuguese",
    "sv": "Swedish",
    "da": "Danish",
    "ru": "Russian",
    "pl": "Polish",
    "fa": "Persian",
    "th": "Thai",
    "tr": "Turkish",
    "ar": "Arabic",
    "no": "Norwegian",
}


def build_rich_document(movie: dict) -> str:
    genres = ", ".join(movie.get("genres") or [])
    keywords = ", ".join((movie.get("keywords") or [])[:12])
    directors = ", ".join((movie.get("directors") or [])[:2])
    cast = ", ".join((movie.get("cast") or [])[:5])
    decade = movie.get("decade") or "Unknown"
    pacing = movie.get("runtimeBucket") or "Standard"
    lang_code = (movie.get("language") or "en").lower()
    lang = LANGUAGE_NAMES.get(lang_code, lang_code.upper())

    year = movie.get("year")
    title_line = f"Title: {movie.get('title', '')}" + (f" ({year})." if year else ".")
    parts = [
        title_line,
        f"Genres: {genres}." if genres else "",
        f"Themes & Keywords: {keywords}." if keywords else "",
        f"Era: {decade}. Pacing: {pacing}. Language: {lang}.",
        f"Directed by {directors}." if directors else "",
        f"Starring {cast}." if cast else "",
        f"Tone: {movie.get('tagline')}" if movie.get("tagline") else "",
        f"Synopsis: {movie.get('overview')}" if movie.get("overview") else "",
    ]
    return " ".join(p for p in parts if p)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate MovieMatch v2 dense film embeddings.")
    parser.add_argument("--meta", required=True, help="Path to catalog.meta.json")
    parser.add_argument("--out", required=True, help="Output path for catalog.vec.bin")
    parser.add_argument(
        "--model",
        default="BAAI/bge-small-en-v1.5",
        help="SentenceTransformer model id (default: BAAI/bge-small-en-v1.5)",
    )
    parser.add_argument("--batch-size", type=int, default=64, help="Encoding batch size")
    parser.add_argument(
        "--quantize",
        choices=["float32", "int8"],
        default="float32",
        help="Vector storage dtype (float32 or compact int8)",
    )
    args = parser.parse_args()

    meta_path = Path(args.meta)
    out_path = Path(args.out)

    with meta_path.open("r", encoding="utf-8") as f:
        meta = json.load(f)

    movies = meta.get("movies") or []
    if not movies:
        print("No movies found in catalog.meta.json", file=sys.stderr)
        return 1

    docs = [build_rich_document(m) for m in movies]
    t0 = time.perf_counter()
    print(f"Loading model {args.model}…", flush=True)
    model = SentenceTransformer(args.model)

    print(f"Encoding {len(docs)} film documents…", flush=True)
    embeddings = model.encode(
        docs,
        batch_size=args.batch_size,
        show_progress_bar=False,
        normalize_embeddings=True,
        convert_to_numpy=True,
    )
    # Mean-center and re-normalize (All-but-the-Top isotropy fix) to remove the
    # shared template cone common in sentence-transformer embeddings.
    if len(embeddings) >= 20:
        embeddings = embeddings - embeddings.mean(axis=0, keepdims=True)
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        embeddings = embeddings / np.maximum(norms, 1e-8)

    embeddings = np.ascontiguousarray(embeddings, dtype="<f4")
    n, dim = embeddings.shape

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_vec = out_path.with_suffix(out_path.suffix + ".tmp")
    if args.quantize == "int8":
        q = np.clip(np.rint(embeddings * 127.0), -127, 127).astype(np.int8)
        raw_bytes = q.tobytes()
    else:
        raw_bytes = embeddings.tobytes()
    with tmp_vec.open("wb") as f:
        f.write(raw_bytes)
    os.replace(tmp_vec, out_path)

    meta["model"] = args.model
    meta["dim"] = int(dim)
    meta["dtype"] = args.quantize
    meta["count"] = int(n)
    tmp_meta = meta_path.with_suffix(meta_path.suffix + ".tmp")
    with tmp_meta.open("w", encoding="utf-8") as f:
        json.dump(meta, f, separators=(",", ":"))
    os.replace(tmp_meta, meta_path)

    elapsed = time.perf_counter() - t0
    mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Wrote {n} x {dim} Float32 vectors ({mb:.2f} MB) in {elapsed:.1f}s -> {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
