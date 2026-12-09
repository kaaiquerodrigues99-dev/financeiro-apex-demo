-- No seed data.
CREATE TABLE IF NOT EXISTS apex_private_state (
 owner TEXT PRIMARY KEY NOT NULL,
 revision INTEGER NOT NULL CHECK(revision > 0),
 payload TEXT NOT NULL CHECK(json_valid(payload) AND length(CAST(payload AS BLOB)) <= 500000),
 operation_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS apex_private_history (
 owner TEXT NOT NULL,
 revision INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at TEXT NOT NULL,
 archived_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(owner,revision)
);
CREATE TRIGGER IF NOT EXISTS apex_private_save_history
AFTER UPDATE ON apex_private_state
FOR EACH ROW WHEN NEW.revision = OLD.revision + 1
BEGIN
 INSERT INTO apex_private_history(owner,revision,payload,updated_at) VALUES(OLD.owner,OLD.revision,OLD.payload,OLD.updated_at);
 DELETE FROM apex_private_history WHERE owner=NEW.owner AND revision < NEW.revision-10;
END;
