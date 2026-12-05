-- TheGamesDB (owner decision, D-40): the user's own API key, encrypted with safeStorage like the
-- other keys, and a fifth artwork source for the 16:9 images chosen from its fanart. SQLite cannot
-- change a CHECK in place: create, copy, rename (as 0022 did).
-- Source: DATA_BASE_CONTEXT.md §3.3 and §3.9, ARCHITECTURE.md §3.39.
ALTER TABLE users ADD COLUMN thegamesdb_api_key_encrypted BLOB;

CREATE TABLE game_artwork_new (
  id            INTEGER PRIMARY KEY,
  game_id       INTEGER NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  kind          TEXT    NOT NULL CHECK (kind IN ('cover_square', 'cover_portrait', 'logo', 'background', 'header', 'launch', 'home')),
  local_path    TEXT    NOT NULL,
  source        TEXT    NOT NULL CHECK (source IN ('steam', 'steamgriddb', 'igdb', 'thegamesdb', 'user')),
  source_url    TEXT,
  width         INTEGER CHECK (width > 0),
  height        INTEGER CHECK (height > 0),
  user_selected INTEGER NOT NULL DEFAULT 0 CHECK (user_selected IN (0, 1)),
  fetched_at    TEXT,
  UNIQUE (game_id, kind)
) STRICT;

INSERT INTO game_artwork_new
  SELECT id, game_id, kind, local_path, source, source_url, width, height, user_selected, fetched_at
  FROM game_artwork;

DROP TABLE game_artwork;
ALTER TABLE game_artwork_new RENAME TO game_artwork;
