// Import this FIRST in a test file: it points the database at a fresh in-memory one before the
// db module opens it, so tests never touch server/data/app.db. (Each test file runs in its own
// process, so every file gets its own empty database.)
process.env.DB_PATH = ':memory:';
