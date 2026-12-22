"""Rebuild a queryable translation index from Git-tracked JSON."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
LANGS = 'ar de en es fr hi it ja ko nl pl pt ru tr zh'.split()


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError('Duplicate key')
    return result


def read(path):
    if not path.exists():
        return {}
    values = json.loads(path.read_text(encoding='utf8'), object_pairs_hook=unique)
    if not isinstance(values, dict) or not all(isinstance(v, str) and v.strip() for v in values.values()):
        raise ValueError(path)
    return values


def params(text):
    return sorted(re.findall(r'{\w+}', text))


def index(root):
    db = sqlite3.connect(':memory:')
    db.execute('CREATE TABLE strings(scope, key, lang, source, value, status, fingerprint)')
    marks = read(root / 'translations.json')
    for scope, folder, languages in [('home', 'locales', LANGS), ('course', 'content/interfaccia', ['en', 'it']), ('studio', 'scripts/studio', ['en', 'it'])]:
        base = root / folder
        source = read(base / 'en.json')
        if not source:
            raise ValueError(f'Missing source in {base}')
        for lang in sorted(set(languages) | {p.stem for p in base.glob('*.json')}):
            target = read(base / f'{lang}.json')
            for key in sorted(source.keys() | target.keys()):
                original, value = source.get(key), target.get(key)
                token = hashlib.sha256(json.dumps([original, value]).encode()).hexdigest()
                mark = marks.get(f'{scope}/{lang}/{key}')
                if original is None:
                    status = 'obsolete'
                elif value is None:
                    status = 'missing'
                elif params(original) != params(value):
                    status = 'invalid'
                elif lang == 'en':
                    status = 'source'
                elif mark == token:
                    status = 'reviewed'
                elif mark == 'draft-' + token:
                    status = 'draft'
                else:
                    status = 'changed'
                db.execute('INSERT INTO strings VALUES(?,?,?,?,?,?,?)',
                           (scope, key, lang, original, value, status, token))
    return db


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['query', 'check', 'review', 'flag'])
    parser.add_argument('args', nargs='*')
    args = parser.parse_args()
    db = index(ROOT)
    if args.action == 'query':
        sql, = args.args
        db.execute('PRAGMA query_only=ON')
        for row in db.execute(sql):
            print(*row, sep='\t')
    elif args.action == 'check':
        issues = list(db.execute("SELECT scope, lang, key, status FROM strings WHERE status NOT IN ('source','reviewed')"))
        for issue in issues:
            print(*issue)
        raise SystemExit(int(any(row[-1] != 'draft' for row in issues)))
    else:
        scope, lang, key = args.args
        row = db.execute('SELECT status, fingerprint FROM strings WHERE scope=? AND lang=? AND key=?',
                         (scope, lang, key)).fetchone()
        if not row or row[0] not in ('reviewed', 'changed', 'draft'):
            parser.error('Choose an existing, structurally valid translation')
        path = ROOT / 'translations.json'
        marks = read(path)
        marks[f'{scope}/{lang}/{key}'] = ('draft-' if args.action == 'flag' else '') + row[1]
        path.write_text(json.dumps(marks, indent=2, sort_keys=True) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
