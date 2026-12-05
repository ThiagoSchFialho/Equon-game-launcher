-- PCSX2 joins Yuzu as a supported emulator (owner decision, D-39). A CHECK cannot change in
-- place: create, copy, rename (foreign keys are off around migrations); Yuzu's row is kept.
-- Source: DATA_BASE_CONTEXT.md §3.12, ARCHITECTURE.md §3.38.
CREATE TABLE emulators_new (
  key             TEXT PRIMARY KEY CHECK (key IN ('yuzu', 'pcsx2')),
  executable_path TEXT NOT NULL,
  rom_directory   TEXT
) STRICT;

INSERT INTO emulators_new (key, executable_path, rom_directory)
  SELECT key, executable_path, rom_directory FROM emulators;

DROP TABLE emulators;
ALTER TABLE emulators_new RENAME TO emulators;
