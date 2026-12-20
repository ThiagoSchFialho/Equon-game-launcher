-- Folders the user makes for the "Em cima" Home (D-43, owner decisions 2026-12-20). A game is in
-- one folder at most (owner decision), and a folder never stays empty: the last game out deletes
-- it, whatever took it out (removed, moved to another folder, or a game removed from Equon). The
-- automatic Switch and PS2 folders (D-42) become two of these, with every game those origins have
-- today; a game of those origins added later goes in no folder. AUTOINCREMENT: the screen keeps the open folder by
-- id, so a deleted folder's id is never reused.
-- Source: DATA_BASE_CONTEXT.md §3.14 and §3.15, ARCHITECTURE.md §3.42.
CREATE TABLE home_folders (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 40)
) STRICT;

CREATE TABLE home_folder_games (
  game_id   INTEGER PRIMARY KEY REFERENCES games (id) ON DELETE CASCADE,
  folder_id INTEGER NOT NULL REFERENCES home_folders (id) ON DELETE CASCADE
) STRICT;

CREATE INDEX home_folder_games_folder ON home_folder_games (folder_id);

CREATE TRIGGER home_folder_games_last_out AFTER DELETE ON home_folder_games
WHEN NOT EXISTS (SELECT 1 FROM home_folder_games WHERE folder_id = OLD.folder_id)
BEGIN
  DELETE FROM home_folders WHERE id = OLD.folder_id;
END;

CREATE TRIGGER home_folder_games_moved_out AFTER UPDATE OF folder_id ON home_folder_games
WHEN NOT EXISTS (SELECT 1 FROM home_folder_games WHERE folder_id = OLD.folder_id)
BEGIN
  DELETE FROM home_folders WHERE id = OLD.folder_id;
END;

INSERT INTO home_folders (name)
  SELECT 'Nintendo Switch' WHERE EXISTS (SELECT 1 FROM games WHERE origin = 'yuzu');
INSERT INTO home_folder_games (folder_id, game_id)
  SELECT f.id, g.id FROM home_folders f, games g WHERE f.name = 'Nintendo Switch' AND g.origin = 'yuzu';

INSERT INTO home_folders (name)
  SELECT 'PlayStation 2' WHERE EXISTS (SELECT 1 FROM games WHERE origin = 'ps2');
INSERT INTO home_folder_games (folder_id, game_id)
  SELECT f.id, g.id FROM home_folders f, games g WHERE f.name = 'PlayStation 2' AND g.origin = 'ps2';
