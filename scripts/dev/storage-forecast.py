"""Estimate SQLite allocation for synthetic accounts. No production data or network."""
import json
from pathlib import Path
import sqlite3

SCHEMA = (Path(__file__).resolve().parents[2] / "apps/admin/schema.sql").read_text()
STAMP = "2026-01-01T00:00:00.000Z"


def allocation(db):
    page = db.execute("PRAGMA page_size").fetchone()[0]
    pages = db.execute("PRAGMA page_count").fetchone()[0]
    free = db.execute("PRAGMA freelist_count").fetchone()[0]
    return pages * page, free * page


def simulate(kib, users=2000):
    db = sqlite3.connect(":memory:")
    db.executescript("PRAGMA foreign_keys=ON;\n" + SCHEMA)
    baseline, _ = allocation(db)
    payload_bytes = max(8, int(kib * 1024))
    payload = json.dumps({"progress": "x" * (payload_bytes - len(json.dumps({"progress": ""})))})
    assert len(payload.encode()) == payload_bytes
    for i in range(1, users + 1):
        uid = f"{i:036d}"
        db.execute("INSERT INTO utenti VALUES (?,?,?,'student',0,?)",
                   (uid, f"student_{i}@example.org", "x" * 100, STAMP))
        db.execute("INSERT INTO user_profiles(user_id,username,recovery_hash,updated_at) VALUES (?,?,?,?)",
                   (uid, f"student_{i}", "x" * 64, STAMP))
        db.execute("INSERT INTO user_progress VALUES (?,?,?)", (uid, payload, STAMP))
        db.executemany("INSERT INTO sessioni VALUES (?,?,'2099-01-01T00:00:00.000Z')",
                       [(f"{i*2+j:064d}", uid) for j in range(2)])
        db.executemany("INSERT INTO question_votes VALUES (?,?,?,'good',1,NULL,?)",
                       [(f"{i*20+j:036d}", f"sample-question-{j}", uid, STAMP) for j in range(20)])
        db.execute("""INSERT INTO community_contributions
            (id,user_id,kind,course,level,target_id,source_locale,target_locale,payload_json,
             license,provenance_json,created_at,updated_at)
            VALUES (?,?,'translation','en','A1','sample','en','it',?,'CC-BY-4.0','{}',?,?)""",
                   (uid, uid, json.dumps({"text": "x" * 1024}), STAMP, STAMP))
        if i in (50, 250, 500, 2000):
            size, _ = allocation(db)
            result = dict(users=i, snapshot_KiB=kib, allocated_MB=round(size/1e6, 2),
                          bytes_per_user=(size-baseline)//i)
            try:
                result["bytes_by_object"] = dict(db.execute("SELECT name,sum(pgsize) FROM dbstat GROUP BY name"))
            except sqlite3.OperationalError as error:
                if "no such table: dbstat" not in str(error):
                    raise
            print(json.dumps(result))
    db.execute("UPDATE sessioni SET expires_at='2001-01-01T00:00:00.000Z'")
    inserts = (users * 2 + 15) // 16
    for i in range(inserts):
        db.execute("INSERT INTO sessioni VALUES (?,?,'2099-01-01T00:00:00.000Z')", (f"new-{i}", uid))
    assert db.execute("SELECT count(*) FROM sessioni").fetchone()[0] == inserts
    size, reusable = allocation(db)
    print(json.dumps(dict(snapshot_KiB=kib, after_cleanup_bytes=size, reusable_bytes=reusable)))
    db.close()


if __name__ == "__main__":
    for snapshot in (0.5, 2, 10, 64):
        simulate(snapshot)
