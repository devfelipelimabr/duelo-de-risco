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

  function backfillPlayerTopScores() {
    const { existing } = db.prepare('SELECT COUNT(*) AS existing FROM player_top_scores').get();
    if (existing > 0) return;

    const rows = db
      .prepare(
        `
        SELECT
          mp.player_id,
          mp.match_id,
          m.mode,
          m.theme,
          mp.score,
          COALESCE(m.finished_at, m.created_at) AS achieved_at
        FROM match_players mp
        JOIN matches m ON m.id = mp.match_id
        JOIN players p ON p.id = mp.player_id
        WHERE mp.score > 0
        ORDER BY mp.player_id ASC, mp.score DESC, achieved_at DESC
      `
      )
      .all();

    if (!rows.length) return;

    const insert = db.prepare(`
      INSERT OR IGNORE INTO player_top_scores (player_id, match_id, mode, theme, score, achieved_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const counts = new Map();
    const tx = db.transaction(() => {
      for (const r of rows) {
        const c = counts.get(r.player_id) || 0;
        if (c >= 5) continue;
        insert.run(r.player_id, r.match_id, r.mode, r.theme, r.score, r.achieved_at);
        counts.set(r.player_id, c + 1);
      }
    });
    tx();
  }

  function initDb() {
    createSchema(db);
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM questions').get();
    if (count < SEED_QUESTIONS.length) {
      seedQuestions(db);
    }
    backfillPlayerTopScores();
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

    const topScores = getPlayerTopScores(player.id, 5);
    return { player, topScores, recentMatches };
  }

  function getPlayerTopScores(playerId, limit = 5) {
    const safeLimit = Math.max(1, Math.min(20, Number(limit) || 5));
    return db
      .prepare(
        `
        SELECT
          id,
          player_id AS playerId,
          match_id AS matchId,
          mode,
          theme,
          score,
          achieved_at AS achievedAt
        FROM player_top_scores
        WHERE player_id = ?
        ORDER BY score DESC, achieved_at DESC, id DESC
        LIMIT ?
      `
      )
      .all(Number(playerId), safeLimit);
  }

  function getGlobalTopScores(limit = 20) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    return db
      .prepare(
        `
        SELECT
          pts.id,
          pts.player_id AS playerId,
          p.username,
          p.avatar_url,
          pts.match_id AS matchId,
          pts.mode,
          pts.theme,
          pts.score,
          pts.achieved_at AS achievedAt
        FROM player_top_scores pts
        JOIN players p ON p.id = pts.player_id
        ORDER BY pts.score DESC, pts.achieved_at DESC, pts.id DESC
        LIMIT ?
      `
      )
      .all(safeLimit);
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

  function getQuestionsForMatch({
    category = null,
    allowedCategories = null,
    excludedCategories = [],
    count = 5,
  } = {}) {
    const targetCount = Math.max(1, Number(count) || 5);
    const normalizedCategory =
      category && !['all', 'todas', 'aleatorio', 'aleatório'].includes(String(category).trim().toLowerCase())
        ? String(category).trim()
        : null;

    const cleanAllowed = Array.isArray(allowedCategories)
      ? [...new Set(allowedCategories.map((c) => String(c || '').trim()).filter(Boolean))]
      : [];

    const cleanExcluded = Array.isArray(excludedCategories)
      ? [...new Set(excludedCategories.map((c) => String(c || '').trim()).filter(Boolean))]
      : [];

    let primaryRows;
    let fallbackRows;

    if (normalizedCategory) {
      primaryRows = db.prepare('SELECT * FROM questions WHERE category = ?').all(normalizedCategory);
      fallbackRows = db.prepare('SELECT * FROM questions WHERE category != ?').all(normalizedCategory);
    } else if (cleanAllowed.length > 0) {
      const placeholders = cleanAllowed.map(() => '?').join(', ');
      primaryRows = db
        .prepare(`SELECT * FROM questions WHERE category IN (${placeholders})`)
        .all(...cleanAllowed);
      fallbackRows = db
        .prepare(`SELECT * FROM questions WHERE category NOT IN (${placeholders})`)
        .all(...cleanAllowed);
    } else if (cleanExcluded.length > 0) {
      const placeholders = cleanExcluded.map(() => '?').join(', ');
      primaryRows = db
        .prepare(`SELECT * FROM questions WHERE category NOT IN (${placeholders})`)
        .all(...cleanExcluded);
      fallbackRows = db
        .prepare(`SELECT * FROM questions WHERE category IN (${placeholders})`)
        .all(...cleanExcluded);
    } else {
      primaryRows = db.prepare('SELECT * FROM questions').all();
      fallbackRows = [];
    }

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

    const shuffleQuestionOptions = (q) => {
      const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
      shuffleInPlace(indexed);
      return {
        ...q,
        options: indexed.map((item) => item.text),
        correctIndex: indexed.findIndex((item) => item.isCorrect),
      };
    };

    for (const targetDiff of curve) {
      const chosen = pickBest(primaryPool, targetDiff) || pickBest(fallbackPool, targetDiff);
      if (chosen) {
        selected.push(shuffleQuestionOptions(mapQuestionRow(chosen)));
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

    const insertTopScore = db.prepare(`
      INSERT OR REPLACE INTO player_top_scores (player_id, match_id, mode, theme, score, achieved_at)
      VALUES (@player_id, @match_id, @mode, @theme, @score, CURRENT_TIMESTAMP)
    `);

    const pruneTopScores = db.prepare(`
      DELETE FROM player_top_scores
      WHERE player_id = ?
        AND id NOT IN (
          SELECT id FROM player_top_scores
          WHERE player_id = ?
          ORDER BY score DESC, achieved_at DESC, id DESC
          LIMIT 5
        )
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

        if (score > 0) {
          insertTopScore.run({
            player_id: playerId,
            match_id: String(id),
            mode: String(mode),
            theme: theme ?? null,
            score,
          });
          pruneTopScores.run(playerId, playerId);
        }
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

  function getAdminOverview() {
    const totals = db
      .prepare(
        `
        SELECT
          (SELECT COUNT(*) FROM players) AS totalPlayers,
          (SELECT COUNT(*) FROM questions) AS totalQuestions,
          (SELECT COUNT(*) FROM matches) AS totalMatches,
          (SELECT COUNT(*) FROM matches WHERE mode = 'solo') AS soloMatches,
          (SELECT COUNT(*) FROM matches WHERE mode != 'solo') AS pvpMatches
      `
      )
      .get();

    const questionsByCategory = db
      .prepare(
        `
        SELECT category, COUNT(*) AS count
        FROM questions
        GROUP BY category
        ORDER BY category ASC
      `
      )
      .all();

    const questionsByDifficulty = db
      .prepare(
        `
        SELECT difficulty, COUNT(*) AS count
        FROM questions
        GROUP BY difficulty
        ORDER BY difficulty ASC
      `
      )
      .all();

    const recentMatches = db
      .prepare(
        `
        SELECT
          m.id,
          m.mode,
          m.theme,
          m.status,
          m.winner_id AS winnerId,
          w.username AS winnerUsername,
          m.created_at AS createdAt,
          m.finished_at AS finishedAt,
          (SELECT COUNT(*) FROM match_players mp WHERE mp.match_id = m.id) AS playerCount,
          (SELECT MAX(mp.score) FROM match_players mp WHERE mp.match_id = m.id) AS topScore
        FROM matches m
        LEFT JOIN players w ON w.id = m.winner_id
        ORDER BY COALESCE(m.finished_at, m.created_at) DESC, m.rowid DESC
        LIMIT 12
      `
      )
      .all();

    const feedbackStats = getFeedbackStats();

    return {
      ...totals,
      feedbackStats,
      questionsByCategory,
      questionsByDifficulty,
      recentMatches,
    };
  }

  function listQuestionsAdmin({ q = '', category = '', difficulty = null, page = 1, limit = 25 } = {}) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const safePage = Math.max(1, Number(page) || 1);
    const offset = (safePage - 1) * safeLimit;

    const where = [];
    const params = [];

    const search = String(q || '').trim();
    if (search) {
      where.push('(prompt LIKE ? OR explanation LIKE ? OR options_json LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const cat = String(category || '').trim();
    if (cat) {
      where.push('category = ?');
      params.push(cat);
    }

    const diff = Number(difficulty);
    if (Number.isInteger(diff) && diff >= 1 && diff <= 5) {
      where.push('difficulty = ?');
      params.push(diff);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM questions ${whereSql}`)
      .get(...params);

    const rows = db
      .prepare(
        `
        SELECT id, category, difficulty, prompt, options_json, correct_index, explanation
        FROM questions
        ${whereSql}
        ORDER BY id DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, safeLimit, offset);

    return {
      items: rows.map(mapQuestionRow),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  function createQuestion({ category, difficulty, prompt, options, correctIndex, explanation }) {
    const info = db
      .prepare(
        `
        INSERT INTO questions (category, difficulty, prompt, options_json, correct_index, explanation)
        VALUES (?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        String(category).trim(),
        Number(difficulty),
        String(prompt).trim(),
        JSON.stringify(options.map((o) => String(o).trim())),
        Number(correctIndex),
        String(explanation).trim()
      );

    const row = db
      .prepare(
        'SELECT id, category, difficulty, prompt, options_json, correct_index, explanation FROM questions WHERE id = ?'
      )
      .get(Number(info.lastInsertRowid));
    return mapQuestionRow(row);
  }

  function updateQuestion(id, { category, difficulty, prompt, options, correctIndex, explanation }) {
    const qId = Number(id);
    const existing = db.prepare('SELECT id FROM questions WHERE id = ?').get(qId);
    if (!existing) return null;

    db.prepare(
      `
      UPDATE questions
      SET category = ?, difficulty = ?, prompt = ?, options_json = ?, correct_index = ?, explanation = ?
      WHERE id = ?
    `
    ).run(
      String(category).trim(),
      Number(difficulty),
      String(prompt).trim(),
      JSON.stringify(options.map((o) => String(o).trim())),
      Number(correctIndex),
      String(explanation).trim(),
      qId
    );

    const row = db
      .prepare(
        'SELECT id, category, difficulty, prompt, options_json, correct_index, explanation FROM questions WHERE id = ?'
      )
      .get(qId);
    return mapQuestionRow(row);
  }

  function deleteQuestion(id) {
    const qId = Number(id);
    const existing = db.prepare('SELECT id FROM questions WHERE id = ?').get(qId);
    if (!existing) return { deleted: false, reason: 'not_found' };

    const used = db
      .prepare('SELECT COUNT(*) AS count FROM match_rounds WHERE question_id = ?')
      .get(qId);
    if (used.count > 0) {
      return { deleted: false, reason: 'in_use', matchRoundsCount: used.count };
    }

    db.prepare('DELETE FROM questions WHERE id = ?').run(qId);
    return { deleted: true };
  }

  function listPlayersAdmin({ q = '', page = 1, limit = 25 } = {}) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const safePage = Math.max(1, Number(page) || 1);
    const offset = (safePage - 1) * safeLimit;

    const where = [];
    const params = [];
    const search = String(q || '').trim();
    if (search) {
      where.push('(p.username LIKE ? OR p.email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM players p ${whereSql}`)
      .get(...params);

    const items = db
      .prepare(
        `
        SELECT
          p.id,
          p.username,
          p.email,
          p.avatar_url,
          p.elo,
          p.wins,
          p.losses,
          p.total_points,
          p.created_at,
          (SELECT COUNT(*) FROM match_players mp WHERE mp.player_id = p.id) AS matches_played,
          (
            SELECT COALESCE(MAX(mp.score), 0)
            FROM match_players mp
            JOIN matches m ON m.id = mp.match_id
            WHERE mp.player_id = p.id AND m.mode = 'solo'
          ) AS best_solo_score
        FROM players p
        ${whereSql}
        ORDER BY p.elo DESC, p.wins DESC, p.id DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, safeLimit, offset);

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  function updatePlayerAdmin(id, updates = {}) {
    const pId = Number(id);
    const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(pId);
    if (!existing) return null;

    const username =
      updates.username !== undefined ? String(updates.username).trim() : existing.username;
    const elo = updates.elo !== undefined ? Math.max(0, Math.round(Number(updates.elo))) : existing.elo;
    const wins = updates.wins !== undefined ? Math.max(0, Math.round(Number(updates.wins))) : existing.wins;
    const losses =
      updates.losses !== undefined ? Math.max(0, Math.round(Number(updates.losses))) : existing.losses;
    const totalPoints =
      updates.total_points !== undefined
        ? Math.max(0, Math.round(Number(updates.total_points)))
        : existing.total_points;

    db.prepare(
      `
      UPDATE players
      SET username = ?, elo = ?, wins = ?, losses = ?, total_points = ?
      WHERE id = ?
    `
    ).run(username, elo, wins, losses, totalPoints, pId);

    return db
      .prepare(
        'SELECT id, username, email, avatar_url, elo, wins, losses, total_points, created_at FROM players WHERE id = ?'
      )
      .get(pId);
  }

  function resetPlayerStats(id) {
    const pId = Number(id);
    const existing = db.prepare('SELECT id FROM players WHERE id = ?').get(pId);
    if (!existing) return null;

    db.prepare('UPDATE players SET elo = 1000, wins = 0, losses = 0, total_points = 0 WHERE id = ?').run(
      pId
    );
    return db
      .prepare(
        'SELECT id, username, email, avatar_url, elo, wins, losses, total_points, created_at FROM players WHERE id = ?'
      )
      .get(pId);
  }

  function deletePlayerAdmin(id) {
    const pId = Number(id);
    const existing = db.prepare('SELECT id FROM players WHERE id = ?').get(pId);
    if (!existing) return false;
    db.prepare('DELETE FROM players WHERE id = ?').run(pId);
    return true;
  }

  function listMatchesAdmin({ mode = '', page = 1, limit = 20 } = {}) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const offset = (safePage - 1) * safeLimit;

    const where = [];
    const params = [];
    const cleanMode = String(mode || '').trim();
    if (cleanMode) {
      where.push('m.mode = ?');
      params.push(cleanMode);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM matches m ${whereSql}`)
      .get(...params);

    const rows = db
      .prepare(
        `
        SELECT
          m.id,
          m.mode,
          m.theme,
          m.status,
          m.winner_id AS winnerId,
          w.username AS winnerUsername,
          m.created_at AS createdAt,
          m.finished_at AS finishedAt
        FROM matches m
        LEFT JOIN players w ON w.id = m.winner_id
        ${whereSql}
        ORDER BY COALESCE(m.finished_at, m.created_at) DESC, m.rowid DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, safeLimit, offset);

    const getMatchPlayers = db.prepare(`
      SELECT
        mp.player_id AS playerId,
        COALESCE(p.username, 'Bot') AS username,
        mp.score,
        mp.final_rank AS finalRank,
        mp.elo_delta AS eloDelta
      FROM match_players mp
      LEFT JOIN players p ON p.id = mp.player_id
      WHERE mp.match_id = ?
      ORDER BY mp.final_rank ASC
    `);

    const items = rows.map((m) => ({
      ...m,
      players: getMatchPlayers.all(m.id),
    }));

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  function mapFeedbackRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      playerId: row.player_id ?? null,
      playerName: row.player_name,
      playerEmail: row.player_email ?? null,
      rating: row.rating,
      category: row.category,
      message: row.message,
      contextMode: row.context_mode ?? null,
      contextScreen: row.context_screen ?? null,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function createFeedback({
    playerId = null,
    playerName = 'Visitante',
    playerEmail = null,
    rating,
    category,
    message,
    contextMode = null,
    contextScreen = 'topbar',
  }) {
    const info = db
      .prepare(
        `
        INSERT INTO feedbacks (
          player_id,
          player_name,
          player_email,
          rating,
          category,
          message,
          context_mode,
          context_screen,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')
      `
      )
      .run(
        playerId ?? null,
        String(playerName || 'Visitante').trim().slice(0, 40) || 'Visitante',
        playerEmail ? String(playerEmail).trim().slice(0, 120) : null,
        Number(rating),
        String(category).trim(),
        String(message).trim(),
        contextMode ? String(contextMode).trim() : null,
        contextScreen ? String(contextScreen).trim() : null
      );

    const row = db.prepare('SELECT * FROM feedbacks WHERE id = ?').get(Number(info.lastInsertRowid));
    return mapFeedbackRow(row);
  }

  function getFeedbackStats() {
    const row = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS newCount,
          SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END) AS inReviewCount,
          SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolvedCount,
          SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archivedCount,
          ROUND(AVG(rating), 2) AS avgRating
        FROM feedbacks
      `
      )
      .get();

    return {
      total: Number(row?.total || 0),
      newCount: Number(row?.newCount || 0),
      inReviewCount: Number(row?.inReviewCount || 0),
      resolvedCount: Number(row?.resolvedCount || 0),
      archivedCount: Number(row?.archivedCount || 0),
      avgRating: row?.avgRating != null ? Number(row.avgRating) : null,
    };
  }

  function listFeedbacksAdmin({ q = '', status = '', category = '', page = 1, limit = 20 } = {}) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const offset = (safePage - 1) * safeLimit;

    const where = [];
    const params = [];

    const search = String(q || '').trim();
    if (search) {
      where.push('(message LIKE ? OR player_name LIKE ? OR COALESCE(player_email, \'\') LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const cleanStatus = String(status || '').trim();
    if (cleanStatus) {
      where.push('status = ?');
      params.push(cleanStatus);
    }

    const cleanCategory = String(category || '').trim();
    if (cleanCategory) {
      where.push('category = ?');
      params.push(cleanCategory);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM feedbacks ${whereSql}`)
      .get(...params);

    const rows = db
      .prepare(
        `
        SELECT *
        FROM feedbacks
        ${whereSql}
        ORDER BY
          CASE status WHEN 'new' THEN 0 WHEN 'in_review' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END ASC,
          created_at DESC,
          id DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, safeLimit, offset);

    return {
      items: rows.map(mapFeedbackRow),
      total: Number(total || 0),
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(Number(total || 0) / safeLimit)),
      stats: getFeedbackStats(),
    };
  }

  function updateFeedbackStatus(id, status) {
    const fId = Number(id);
    const existing = db.prepare('SELECT id FROM feedbacks WHERE id = ?').get(fId);
    if (!existing) return null;

    db.prepare(
      `
      UPDATE feedbacks
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `
    ).run(String(status).trim(), fId);

    const row = db.prepare('SELECT * FROM feedbacks WHERE id = ?').get(fId);
    return mapFeedbackRow(row);
  }

  function deleteFeedback(id) {
    const fId = Number(id);
    const existing = db.prepare('SELECT id FROM feedbacks WHERE id = ?').get(fId);
    if (!existing) return false;
    db.prepare('DELETE FROM feedbacks WHERE id = ?').run(fId);
    return true;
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
    getPlayerTopScores,
    getGlobalTopScores,
    getCategories,
    getQuestionsForMatch,
    recordMatch,
    getAdminOverview,
    listQuestionsAdmin,
    createQuestion,
    updateQuestion,
    deleteQuestion,
    listPlayersAdmin,
    updatePlayerAdmin,
    resetPlayerStats,
    deletePlayerAdmin,
    listMatchesAdmin,
    createFeedback,
    getFeedbackStats,
    listFeedbacksAdmin,
    updateFeedbackStatus,
    deleteFeedback,
    close,
  };
}
