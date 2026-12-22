import json
from pathlib import Path
import tempfile
import unittest
from i18n import index, ROOT, LANGS


class Catalog(unittest.TestCase):
    def test_inventory(self):
        db = index(ROOT)
        self.addCleanup(db.close)
        self.assertTrue(set(LANGS) <= {r[0] for r in db.execute("SELECT DISTINCT lang FROM strings WHERE scope='home'")})
        self.assertEqual([], list(db.execute("SELECT key, lang FROM strings WHERE status NOT IN ('source','draft','reviewed')")))

    def test_edits(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ['locales', 'content/interfaccia', 'scripts/studio']:
                (root / name).mkdir(parents=True)
                (root / name / 'en.json').write_text('{"title":"Learn {x}"}')
            target = root / 'locales/it.json'
            target.write_text('{"title":"Impara {x}", "old":"X"}')
            sql = "SELECT status, fingerprint FROM strings WHERE scope='home' AND lang='it' AND key=?"
            def get(key='title'):
                db = index(root)
                self.addCleanup(db.close)
                return db.execute(sql, (key,)).fetchone()
            self.assertEqual('obsolete', get('old')[0])
            (root / 'translations.json').write_text(json.dumps({'home/it/title':get()[1]}))
            self.assertEqual('reviewed', get()[0])
            (root / 'locales/en.json').write_text('{"title":"Study {x}"}')
            self.assertEqual('changed', get()[0])
            target.write_text('{"title":"Studio"}')
            self.assertEqual('invalid', get()[0])
            target.unlink()
            self.assertEqual('missing', get()[0])


if __name__ == '__main__':
    unittest.main()
