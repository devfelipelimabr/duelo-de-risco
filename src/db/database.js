import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data/show_milhao.db');

export function resolveDbPath(dbPath) {
  const chosen = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (chosen === ':memory:') {
    return ':memory:';
  }
  return path.resolve(chosen);
}

export function openDatabase(dbPath) {
  const resolved = resolveDbPath(dbPath);
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const db = new DatabaseSync(resolved);
  db.pragma = (clause) => db.exec(`PRAGMA ${clause}`);
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback error if transaction already closed
      }
      throw err;
    }
  };

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      google_id TEXT UNIQUE,
      email TEXT,
      avatar_url TEXT,
      elo INTEGER DEFAULT 1000,
      wins INTEGER DEFAULT 0,
      losses INTEGER DEFAULT 0,
      total_points INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      player_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      difficulty INTEGER NOT NULL CHECK(difficulty BETWEEN 1 AND 5),
      prompt TEXT NOT NULL UNIQUE,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL CHECK(correct_index BETWEEN 0 AND 3),
      explanation TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      theme TEXT,
      status TEXT NOT NULL,
      winner_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      finished_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS match_players (
      match_id TEXT NOT NULL,
      player_id INTEGER NOT NULL,
      score INTEGER NOT NULL,
      eliminated_round INTEGER,
      final_rank INTEGER NOT NULL,
      elo_delta INTEGER NOT NULL,
      PRIMARY KEY(match_id, player_id),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      multiplier REAL NOT NULL,
      is_decisive INTEGER DEFAULT 0,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id)
    );

    CREATE TABLE IF NOT EXISTS player_top_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL,
      match_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      theme TEXT,
      score INTEGER NOT NULL,
      achieved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(player_id, match_id),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feedbacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER,
      player_name TEXT NOT NULL,
      player_email TEXT,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      category TEXT NOT NULL CHECK(category IN ('suggestion', 'bug', 'question_issue', 'praise')),
      message TEXT NOT NULL,
      context_mode TEXT,
      context_screen TEXT,
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'in_review', 'resolved', 'archived')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_questions_category_difficulty
      ON questions (category, difficulty);

    CREATE INDEX IF NOT EXISTS idx_players_elo_wins
      ON players (elo DESC, wins DESC);

    CREATE INDEX IF NOT EXISTS idx_match_players_player_id
      ON match_players (player_id);

    CREATE INDEX IF NOT EXISTS idx_sessions_player_id
      ON sessions (player_id);

    CREATE INDEX IF NOT EXISTS idx_player_top_scores_player_score
      ON player_top_scores (player_id, score DESC, achieved_at DESC);

    CREATE INDEX IF NOT EXISTS idx_feedbacks_status_created
      ON feedbacks (status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_feedbacks_category_created
      ON feedbacks (category, created_at DESC);
  `);

  // Safe migration for existing databases created before Google OAuth columns
  const cols = db.prepare('PRAGMA table_info(players)').all().map((c) => c.name);
  if (!cols.includes('google_id')) {
    db.exec('ALTER TABLE players ADD COLUMN google_id TEXT;');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_players_google_id ON players (google_id);');
  }
  if (!cols.includes('email')) {
    db.exec('ALTER TABLE players ADD COLUMN email TEXT;');
  }
  if (!cols.includes('avatar_url')) {
    db.exec('ALTER TABLE players ADD COLUMN avatar_url TEXT;');
  }
}
