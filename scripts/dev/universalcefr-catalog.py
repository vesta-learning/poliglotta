#!/usr/bin/env python3
"""Refresh the UniversalCEFR public repository catalog (metadata only)."""

import concurrent.futures
import json
from pathlib import Path
import re
from urllib.request import urlopen


API = "https://huggingface.co/api/datasets?author=UniversalCEFR&limit=1000"
BASE = "https://huggingface.co/datasets/"
TARGET = Path(__file__).resolve().parents[2] / "docs" / "universalcefr-catalog.json"


def request(url):
    with urlopen(url, timeout=30) as response:
        return response.read().decode("utf-8")


def field(card, label, multiline=False):
    suffix = r"[\s\S]*" if multiline else r"[^\n]*"
    match = re.search(rf"(?im)^{label}:[ \t]*({suffix})", card)
    return match.group(1).strip() if match else None


def entry(repo):
    name = repo["id"]
    revision = repo["sha"]
    card_url = f"{BASE}{name}/raw/{revision}/README.md"
    card = request(card_url)
    tags = repo["tags"]
    return {
        "id": name,
        "revision": revision,
        "dataset_url": f"{BASE}{name}",
        "dataset_card_url": card_url,
        "languages": sorted(tag.split(":", 1)[1] for tag in tags if tag.startswith("language:")),
        "license_tags": sorted(tag.split(":", 1)[1] for tag in tags if tag.startswith("license:")),
        "card_license": field(card, "Dataset License"),
        "original_repository": field(card, "Dataset Repository"),
        "original_paper": field(card, r"Original Dataset Paper(?:s|/s)?", multiline=True) or (
            "Imperial et al. (2026). ComplexityMT: Benchmarking the Interaction Between Text Complexity and Machine Translation. https://arxiv.org/abs/2606.05421"
            if name == "UniversalCEFR/ComplexityMT" else None
        ),
    }


def main():
    repositories = sorted(
        (repo for repo in json.loads(request(API)) if not repo["private"] and not repo["disabled"]),
        key=lambda repo: repo["id"],
    )
    if len(repositories) >= 1000:
        raise RuntimeError("API limit reached; pagination required")
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        entries = list(executor.map(entry, repositories))
    result = {"source": API, "count": len(entries), "datasets": entries}
    TARGET.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Cataloged {len(entries)} repositories")


if __name__ == "__main__":
    main()
