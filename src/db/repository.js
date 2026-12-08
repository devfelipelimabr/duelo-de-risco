import crypto from 'node:crypto';
import { openDatabase, createSchema } from './database.js';
import { seedQuestions, SEED_QUESTIONS } from './seedQuestions.js';

function mapQuestionRow(row) {
  return {
    id: row.id,
    category: row.category,
    difficulty: row.difficulty,
    prompt: row.prompt,
    options: JSON.parse(row.options_json),
    correctIndex: row.correct_index,
    explanation: row.explanation,
  };
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDifficultyCurve(count) {
  if (count <= 0) return [];
  if (count === 1) return [1];
  const curve = [];
  for (let i = 0; i < count; i += 1) {
    const d = Math.round(1 + (i * 4) / (count - 1));
    curve.push(Math.min(5, Math.max(1, d)));
  }
  return curve;
}

export function createRepository(dbPath) {
  const db = openDatabase(dbPath);

  function initDb() {
    createSchema(db);
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM questions').get();
    if (count < SEED_QUESTIONS.length) {
      seedQuestions(db);
    }
  }

  function getOrCreatePlayer(username) {
    const cleanName = String(username || '').trim();
    if (!cleanName) {
      throw new Error('Username must be a non-empty string');
    }

    db.prepare('INSERT OR IGNORE INTO players (username) VALUES (?)').run(cleanName);
    return db
      .prepare(
        'SELECT id, username, elo, wins, losses, total_points FROM players WHERE username = ?'
      )
      .get(cleanName);
  }

  function getPlayerStats(username) {
    const cleanName = String(username || '').trim();
    const player = db
      .prepare(
        'SELECT id, username, elo, wins, losses, total_points, created_at FROM players WHERE username = ?'
      )
      .get(cleanName);

    if (!player) {
      return { player: null, recentMatches: [] };
    }

    const recentMatches = db
      .prepare(
        `
        SELECT
          m.id AS matchId,
          m.mode,
          m.theme,
          m.status,
          m.winner_id AS winnerId,
          mp.score,
          mp.eliminated_round AS eliminatedRound,
          mp.final_rank AS finalRank,
          mp.elo_delta AS eloDelta,
          m.created_at AS createdAt,
          m.finished_at AS finishedAt
        FROM match_players mp
        JOIN matches m ON m.id = mp.match_id
        WHERE mp.player_id = ?
        ORDER BY COALESCE(m.finished_at, m.created_at) DESC, m.rowid DESC
        LIMIT 20
      `
      )
      .all(player.id);

    return { player, recentMatches };
  }

  function getLeaderboard(limit = 20) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    return db
      .prepare(
        `
        SELECT id, username, elo, wins, losses, total_points
        FROM players
        ORDER BY elo DESC, wins DESC, total_points DESC, id ASC
        LIMIT ?
      `
      )
      .all(safeLimit);
  }

  function getSoloLeaderboard(limit = 20) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    return db
      .prepare(
        `
        SELECT
          p.id,
          p.username,
          p.avatar_url,
          MAX(mp.score) AS best_score,
          COUNT(mp.match_id) AS solo_games
        FROM match_players mp
        JOIN matches m ON m.id = mp.match_id
        JOIN players p ON p.id = mp.player_id
        WHERE m.mode = 'solo'
        GROUP BY p.id
        ORDER BY best_score DESC, solo_games ASC, p.id ASC
        LIMIT ?
      `
      )
      .all(safeLimit);
  }

  function getCategories() {
    return db
      .prepare(
        `
        SELECT category, COUNT(*) AS count
        FROM questions
        GROUP BY category
        ORDER BY category ASC
      `
      )
      .all();
  }

  function getQuestionsForMatch({ category = null, count = 5 } = {}) {
    const targetCount = Math.max(1, Number(count) || 5);
    const normalizedCategory =
      category && !['all', 'todas', 'aleatorio', 'aleatório'].includes(String(category).trim().toLowerCase())
        ? String(category).trim()
        : null;

    const primaryRows = normalizedCategory
      ? db.prepare('SELECT * FROM questions WHERE category = ?').all(normalizedCategory)
      : db.prepare('SELECT * FROM questions').all();

    const fallbackRows = normalizedCategory
      ? db.prepare('SELECT * FROM questions WHERE category != ?').all(normalizedCategory)
      : [];

    const primaryPool = shuffleInPlace([...primaryRows]);
    const fallbackPool = shuffleInPlace([...fallbackRows]);
    const usedIds = new Set();
    const curve = buildDifficultyCurve(targetCount);
    const selected = [];

    const pickBest = (pool, targetDiff) => {
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < pool.length; i += 1) {
        const candidate = pool[i];
        if (usedIds.has(candidate.id)) continue;
        const dist = Math.abs(candidate.difficulty - targetDiff);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
          if (dist === 0) break;
        }
      }
      if (bestIdx === -1) return null;
      const chosen = pool[bestIdx];
      usedIds.add(chosen.id);
      return chosen;
    };

    for (const targetDiff of curve) {
      const chosen = pickBest(primaryPool, targetDiff) || pickBest(fallbackPool, targetDiff);
      if (chosen) {
        selected.push(mapQuestionRow(chosen));
      }
    }

    selected.sort((a, b) => a.difficulty - b.difficulty);
    return selected;
  }

  function recordMatch({
    id,
    mode,
    theme = null,
    status = 'finished',
    winnerId = null,
    players = [],
    rounds = [],
  }) {
    const insertMatch = db.prepare(`
      INSERT OR REPLACE INTO matches (id, mode, theme, status, winner_id, finished_at)
      VALUES (@id, @mode, @theme, @status, @winner_id, CURRENT_TIMESTAMP)
    `);

    const insertMatchPlayer = db.prepare(`
      INSERT OR REPLACE INTO match_players (
        match_id, player_id, score, eliminated_round, final_rank, elo_delta
      )
      VALUES (@match_id, @player_id, @score, @eliminated_round, @final_rank, @elo_delta)
    `);

    const updatePlayer = db.prepare(`
      UPDATE players
      SET
        elo = MAX(0, elo + @elo_delta),
        wins = wins + @win_inc,
        losses = losses + @loss_inc,
        total_points = total_points + @score
      WHERE id = @player_id
    `);

    const insertMatchRound = db.prepare(`
      INSERT INTO match_rounds (match_id, round_number, question_id, multiplier, is_decisive)
      VALUES (@match_id, @round_number, @question_id, @multiplier, @is_decisive)
    `);

    const persistedWinnerId =
      winnerId != null && Number(winnerId) > 0 ? Number(winnerId) : null;

    const tx = db.transaction(() => {
      insertMatch.run({
        id: String(id),
        mode: String(mode),
        theme: theme ?? null,
        status: String(status),
        winner_id: persistedWinnerId,
      });

      const isSolo = String(mode) === 'solo';

      for (const p of players) {
        const playerId = Number(p.playerId ?? p.player_id ?? p.id);
        if (!Number.isFinite(playerId) || playerId < 0) {
          continue;
        }

        const score = Number(p.score ?? 0);
        const eliminatedRound =
          p.eliminatedRound ?? p.eliminated_round ?? null;
        const finalRank = Number(p.finalRank ?? p.final_rank ?? 1);
        const eloDelta = isSolo ? 0 : Number(p.eloDelta ?? p.elo_delta ?? 0);
        const isWinner =
          p.won === true ||
          (persistedWinnerId != null && playerId === persistedWinnerId) ||
          finalRank === 1;

        insertMatchPlayer.run({
          match_id: String(id),
          player_id: playerId,
          score,
          eliminated_round: eliminatedRound,
          final_rank: finalRank,
          elo_delta: eloDelta,
        });

        updatePlayer.run({
          player_id: playerId,
          elo_delta: eloDelta,
          win_inc: isSolo ? 0 : isWinner ? 1 : 0,
          loss_inc: isSolo ? 0 : isWinner ? 0 : 1,
          score,
        });
      }

      for (const r of rounds) {
        const roundNumber = Number(r.roundNumber ?? r.round_number);
        const questionId = Number(r.questionId ?? r.question_id);
        const multiplier = Number(r.multiplier ?? 1);
        const isDecisive = r.isDecisive ?? r.is_decisive ? 1 : 0;

        insertMatchRound.run({
          match_id: String(id),
          round_number: roundNumber,
          question_id: questionId,
          multiplier,
          is_decisive: isDecisive,
        });
      }
    });

    tx();
  }

  function upsertGooglePlayer({ googleId, email = null, name = 'Jogador', avatarUrl = null }) {
    const cleanGoogleId = String(googleId || '').trim();
    if (!cleanGoogleId) {
      throw new Error('googleId is required');
    }

    const existing = db
      .prepare(
        'SELECT id, username, email, avatar_url, elo, wins, losses, total_points FROM players WHERE google_id = ?'
      )
      .get(cleanGoogleId);

    if (existing) {
      db.prepare('UPDATE players SET email = ?, avatar_url = ? WHERE id = ?').run(
        email ?? existing.email,
        avatarUrl ?? existing.avatar_url,
        existing.id
      );
      return db
        .prepare(
          'SELECT id, username, email, avatar_url, elo, wins, losses, total_points FROM players WHERE id = ?'
        )
        .get(existing.id);
    }

    const baseName = String(name || 'Jogador')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 16) || 'Jogador';

    let candidate = baseName.length >= 2 ? baseName : `${baseName}01`;
    let suffix = 2;
    while (db.prepare('SELECT 1 FROM players WHERE username = ?').get(candidate)) {
      const tag = ` #${suffix}`;
      candidate = `${baseName.slice(0, 20 - tag.length)}${tag}`;
      suffix += 1;
    }

    db.prepare(
      'INSERT INTO players (username, google_id, email, avatar_url) VALUES (?, ?, ?, ?)'
    ).run(candidate, cleanGoogleId, email, avatarUrl);

    return db
      .prepare(
        'SELECT id, username, email, avatar_url, elo, wins, losses, total_points FROM players WHERE google_id = ?'
      )
      .get(cleanGoogleId);
  }

  function createSession(playerId, ttlMs = 7 * 24 * 60 * 60 * 1000) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + ttlMs;
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    db.prepare('INSERT INTO sessions (token, player_id, expires_at) VALUES (?, ?, ?)').run(
      token,
      Number(playerId),
      expiresAt
    );
    return token;
  }

  function getSessionPlayer(token) {
    if (!token || typeof token !== 'string') return null;
    const row = db
      .prepare(
        `
        SELECT p.id, p.username, p.email, p.avatar_url, p.elo, p.wins, p.losses, p.total_points, s.expires_at
        FROM sessions s
        JOIN players p ON p.id = s.player_id
        WHERE s.token = ?
      `
      )
      .get(token);

    if (!row) return null;
    if (Number(row.expires_at) < Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }

    return {
      id: row.id,
      username: row.username,
      email: row.email,
      avatar_url: row.avatar_url,
      elo: row.elo,
      wins: row.wins,
      losses: row.losses,
      total_points: row.total_points,
    };
  }

  function deleteSession(token) {
    if (!token) return;
    db.prepare('DELETE FROM sessions WHERE token = ?').run(String(token));
  }

  function close() {
    db.close();
  }

  return {
    db,
    initDb,
    getOrCreatePlayer,
    upsertGooglePlayer,
    createSession,
    getSessionPlayer,
    deleteSession,
    getPlayerStats,
    getLeaderboard,
    getSoloLeaderboard,
    getCategories,
    getQuestionsForMatch,
    recordMatch,
    close,
  };
}
