"""Validate the editorial syllabus and optionally build the local review copy."""
import argparse
import csv
import json
import subprocess
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEVELS = 'A1 A2 B1 B2 C1 C2'.split()


def read_syllabus():
    with (ROOT / 'sources/en/rules.csv').open(encoding='utf-8') as stream:
        rows = list(csv.DictReader(stream))
    seen = set()
    for row in rows:
        slug = row['slug']
        if not all(row[k] for k in ('slug', 'objective', 'example', 'chapter', 'refs', 'state', 'evidence')):
            raise ValueError(row)
        if slug in seen or set(row['prerequisites'].split()) - seen:
            raise ValueError(f'{slug}: duplicate or unresolved prerequisite')
        seen.add(slug)
    levels = [row['level'] for row in rows]
    if levels != sorted(levels) or list(dict.fromkeys(levels)) != LEVELS:
        raise ValueError('Expected A1 through C2 in teaching order')
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview', action='store_true')
    rows = read_syllabus()
    parser.add_argument('--json', action='store_true')
    print(json.dumps(rows) if parser.parse_args().json else dict(Counter(row['level'] for row in rows)))
    if parser.parse_args().preview:
        subprocess.run(['node', 'scripts/studio/build.mjs'], cwd=ROOT, input=json.dumps(rows),
                       text=True, check=True)
