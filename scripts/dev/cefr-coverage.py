"""Audit CEFR label coverage at pinned revisions. No text is written or logged."""
from collections import Counter
import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
catalog = json.loads((ROOT / "docs/universalcefr-catalog.json").read_text())
summary = {}
for entry in catalog["datasets"]:
    name, rev = entry["id"], entry["revision"]
    if name == "UniversalCEFR/ComplexityMT":
        continue  # Separate translation benchmark
    counts = Counter()
    with urlopen(f"https://huggingface.co/api/datasets/{name}/tree/{rev}?recursive=true", timeout=60) as response:
        files = [f["path"] for f in json.load(response) if f["path"].endswith(".json")]
    if not files:
        raise ValueError(f"No JSON files for {name}")
    for path in files:
        with urlopen(f"https://huggingface.co/datasets/{name}/resolve/{rev}/{quote(path)}", timeout=90) as response:
            for row in json.load(response):
                counts[(row["lang"], row["category"], row["format"], str(row["cefr_level"]))] += 1
    summary[name] = [dict(language=k[0], category=k[1], unit=k[2], level=k[3], count=v)
                     for k, v in sorted(counts.items())]
    print(name, sum(counts.values()), flush=True)
out = ROOT / "docs/universalcefr-coverage.json"
temp = out.with_suffix(".json.tmp")
temp.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
temp.replace(out)
