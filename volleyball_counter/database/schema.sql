CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner TEXT NOT NULL,
    client_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    duration INTEGER NOT NULL CHECK (duration > 0),
    count INTEGER NOT NULL CHECK (count >= 0),
    frequency REAL NOT NULL,
    device TEXT NOT NULL,
    note TEXT NOT NULL,
    goal INTEGER NOT NULL,
    demo INTEGER NOT NULL,
    UNIQUE(owner, client_id)
);
CREATE INDEX IF NOT EXISTS by_date ON sessions(owner, created_at DESC, id DESC);
