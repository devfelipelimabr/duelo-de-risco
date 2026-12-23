import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

import { createRepository } from '../src/db/repository.js';
import { DEFAULT_TIMERS } from '../src/game/constants.js';
import { MatchRoom } from '../src/game/MatchRoom.js';
import { createAppServer } from '../src/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const FAST_TIMERS = {
  prepMs: 600,
  roundTimeMs: 1200,
  abilityWindowMs: 800,
  roundResultMs: 80,
  decisiveChoiceMs: 600,
  botPrepDelayMs: 15,
  botAbilityDelayMs: 25,
  botMinThinkMs: 40,
  botMaxThinkMs: 100,
  botDecisiveDelayMs: 15,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class WsTestClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.messages = [];
    this.waiters = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.once('open', () => resolve(this));
      ws.once('error', reject);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        this.messages.push(msg);
        for (let i = this.waiters.length - 1; i >= 0; i -= 1) {
          const waiter = this.waiters[i];
          if (waiter.predicate(msg)) {
            clearTimeout(waiter.timer);
            this.waiters.splice(i, 1);
            waiter.resolve(msg);
          }
        }
      });
    });
  }

  send(payload) {
    this.ws.send(JSON.stringify(payload));
  }

  waitFor(predicate, timeoutMs = 4000, label = 'message') {
    const existing = this.messages.find(predicate);
    if (existing) {
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx !== -1) this.waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for ${label}`));
      }, timeoutMs);
      this.waiters.push({ predicate, resolve, timer });
    });
  }

  waitForNext(predicate, fromIndex = this.messages.length, timeoutMs = 4000, label = 'next message') {
    for (let i = fromIndex; i < this.messages.length; i += 1) {
      if (predicate(this.messages[i])) {
        return Promise.resolve(this.messages[i]);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx !== -1) this.waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for ${label}`));
      }, timeoutMs);
      this.waiters.push({ predicate, resolve, timer });
    });
  }

  latestRoomState() {
    for (let i = this.messages.length - 1; i >= 0; i -= 1) {
      if (this.messages[i].type === 'room_state') {
        return this.messages[i].state;
      }
    }
    return null;
  }

  close() {
    return new Promise((resolve) => {
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        resolve();
        return;
      }
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

function assertNoSecretKeys(obj, pathPrefix = 'root') {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoSecretKeys(item, `${pathPrefix}[${idx}]`));
    return;
  }
  for (const [key, value] of Object.entries(obj)) {
    assert.notEqual(key, 'correctIndex', `Secret key "correctIndex" leaked at ${pathPrefix}.${key}`);
    assert.notEqual(key, 'correct_index', `Secret key "correct_index" leaked at ${pathPrefix}.${key}`);
    assert.notEqual(key, 'explanation', `Secret key "explanation" leaked at ${pathPrefix}.${key}`);
    assertNoSecretKeys(value, `${pathPrefix}.${key}`);
  }
}

// ============================================================================
// 1. SQLite Schema & Seeded Question Bank
// ============================================================================
test('SQLite schema, 1240 Portuguese questions across 16 categories & difficulties 1-5, balanced A/B/C/D, and difficulty curve', () => {
  const repo = createRepository(':memory:');
  try {
    repo.initDb();

    // Verify all 5 required tables exist
    const tables = repo.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => r.name);

    for (const expectedTable of ['players', 'questions', 'matches', 'match_players', 'match_rounds']) {
      assert.ok(tables.includes(expectedTable), `Missing SQLite table: ${expectedTable}`);
    }

    // Verify 1240 seeded questions across all 16 categories
    const categories = repo.getCategories();
    const expectedCategories = [
      'Abuso de Autoridade (Lei 13.869)',
      'Ciência',
      'Combate ao Crime Organizado (Lei 15.358)',
      'Conhecimentos Gerais',
      'Constituição Federal (CF/88)',
      'Cultura Pop',
      'Código de Ética (Dec. 1.171)',
      'Estatuto das GCM (Lei 13.022)',
      'Estatuto do Desarmamento (Lei 10.826)',
      'Games',
      'Geografia',
      'História',
      'LOM de Salvador',
      'Lei Maria da Penha (Lei 11.340)',
      'Lei de Drogas (Lei 11.343)',
      'NR-23 (Proteção Contra Incêndios)',
    ].sort();
    const actualCategories = categories.map((c) => c.category).sort();
    assert.deepEqual(actualCategories, expectedCategories, 'Expected all 16 categories');
    assert.equal(categories.length, 16, 'Expected exactly 16 categories');
    const totalQuestions = categories.reduce((sum, c) => sum + c.count, 0);
    assert.equal(totalQuestions, 1240, `Expected exactly 1240 questions, got ${totalQuestions}`);

    for (const cat of expectedCategories) {
      const entry = categories.find((c) => c.category === cat);
      assert.ok(entry && entry.count >= 40, `Category "${cat}" should have >= 40 questions`);

      // Verify difficulties 1..5 all present in each category
      const diffs = repo.db
        .prepare('SELECT DISTINCT difficulty FROM questions WHERE category = ? ORDER BY difficulty ASC')
        .all(cat)
        .map((r) => r.difficulty);
      assert.deepEqual(diffs, [1, 2, 3, 4, 5], `Category "${cat}" missing difficulty levels`);
    }

    // Verify legal/special categories question counts per difficulty
    for (const legalCat of [
      'Estatuto das GCM (Lei 13.022)',
      'Constituição Federal (CF/88)',
      'Código de Ética (Dec. 1.171)',
    ]) {
      const legalEntry = categories.find((c) => c.category === legalCat);
      assert.equal(legalEntry?.count, 60, `Expected exactly 60 questions in ${legalCat}`);
      const legalByDiff = repo.db
        .prepare(
          'SELECT difficulty, COUNT(*) AS count FROM questions WHERE category = ? GROUP BY difficulty ORDER BY difficulty ASC'
        )
        .all(legalCat);
      assert.deepEqual(
        legalByDiff.map((r) => [r.difficulty, r.count]),
        [
          [1, 12],
          [2, 12],
          [3, 12],
          [4, 12],
          [5, 12],
        ],
        `${legalCat} must have exactly 12 questions per difficulty 1..5`
      );
    }

    for (const newCat of [
      'LOM de Salvador',
      'Estatuto do Desarmamento (Lei 10.826)',
      'Lei Maria da Penha (Lei 11.340)',
      'Lei de Drogas (Lei 11.343)',
      'Abuso de Autoridade (Lei 13.869)',
      'Combate ao Crime Organizado (Lei 15.358)',
      'NR-23 (Proteção Contra Incêndios)',
    ]) {
      const newEntry = categories.find((c) => c.category === newCat);
      assert.equal(newEntry?.count, 40, `Expected exactly 40 questions in ${newCat}`);
      const newByDiff = repo.db
        .prepare(
          'SELECT difficulty, COUNT(*) AS count FROM questions WHERE category = ? GROUP BY difficulty ORDER BY difficulty ASC'
        )
        .all(newCat);
      assert.deepEqual(
        newByDiff.map((r) => [r.difficulty, r.count]),
        [
          [1, 8],
          [2, 8],
          [3, 8],
          [4, 8],
          [5, 8],
        ],
        `${newCat} must have exactly 8 questions per difficulty 1..5`
      );
    }

    // Verify question structure integrity, uniqueness, and balanced A/B/C/D distribution (310 each)
    const allRows = repo.db.prepare('SELECT * FROM questions').all();
    assert.equal(allRows.length, 1240);
    const uniquePrompts = new Set(allRows.map((r) => r.prompt.trim().toLowerCase()));
    assert.equal(uniquePrompts.size, 1240, 'All 1240 prompts must be unique');
    const optionIndexCounts = [0, 0, 0, 0];
    for (const row of allRows) {
      const options = JSON.parse(row.options_json);
      assert.equal(options.length, 4, `Question ${row.id} must have 4 options`);
      assert.ok(row.correct_index >= 0 && row.correct_index <= 3, `Invalid correct_index on question ${row.id}`);
      optionIndexCounts[row.correct_index] += 1;
      assert.ok(typeof row.explanation === 'string' && row.explanation.trim().length > 5);
    }
    assert.deepEqual(optionIndexCounts, [310, 310, 310, 310], 'Expected balanced 310/310/310/310 A/B/C/D distribution');

    // Verify difficulty curve ordering (5 questions: 1 -> 5, distinct IDs)
    const matchQuestions = repo.getQuestionsForMatch({ count: 5 });
    assert.equal(matchQuestions.length, 5);
    const ids = new Set(matchQuestions.map((q) => q.id));
    assert.equal(ids.size, 5, 'Match questions must be distinct');
    for (let i = 1; i < matchQuestions.length; i += 1) {
      assert.ok(
        matchQuestions[i].difficulty >= matchQuestions[i - 1].difficulty,
        'Questions must follow non-decreasing difficulty curve'
      );
    }
    assert.equal(matchQuestions[0].difficulty, 1);
    assert.equal(matchQuestions[matchQuestions.length - 1].difficulty, 5);

    // Verify themed selection filters by category (Games, Estatuto das GCM, Constituição Federal & Código de Ética)
    const gamesQuestions = repo.getQuestionsForMatch({ category: 'Games', count: 5 });
    assert.equal(gamesQuestions.length, 5);
    assert.ok(gamesQuestions.every((q) => q.category === 'Games'));

    for (const legalCat of [
      'Estatuto das GCM (Lei 13.022)',
      'Constituição Federal (CF/88)',
      'Código de Ética (Dec. 1.171)',
    ]) {
      const legalQuestions = repo.getQuestionsForMatch({ category: legalCat, count: 5 });
      assert.equal(legalQuestions.length, 5);
      assert.ok(legalQuestions.every((q) => q.category === legalCat));
      assert.equal(legalQuestions[0].difficulty, 1);
      assert.equal(legalQuestions[4].difficulty, 5);
    }
  } finally {
    repo.close();
  }
});

// ============================================================================
// 2. Anti-Cheat & Server Deadline Enforcement
// ============================================================================
test('Anti-cheat: question phase WS room_state never leaks correctIndex/explanation and server enforces deadlines', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: {
      ...FAST_TIMERS,
      roundTimeMs: 220,
      abilityWindowMs: 150,
    },
  });
  const { wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await Promise.all([c1.connect(), c2.connect()]);

    c1.send({ type: 'auth', username: 'AntiCheatA' });
    c2.send({ type: 'auth', username: 'AntiCheatB' });
    await Promise.all([
      c1.waitFor((m) => m.type === 'auth_ok'),
      c2.waitFor((m) => m.type === 'auth_ok'),
    ]);

    c1.send({ type: 'create_room', mode: 'duel_1v1', totalRounds: 2 });
    const lobbyState = await c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'lobby');
    const code = lobbyState.state.code;
    const roomId = lobbyState.state.roomId;

    c2.send({ type: 'join_room', code });
    await c2.waitFor((m) => m.type === 'room_state' && m.state.players.length === 2);

    c1.send({ type: 'start_match', roomId });
    await Promise.all([
      c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'prep'),
      c2.waitFor((m) => m.type === 'room_state' && m.state.phase === 'prep'),
    ]);

    c1.send({ type: 'select_loadout', roomId, abilities: ['nevoa', 'escudo', 'cartas'] });
    c2.send({ type: 'select_loadout', roomId, abilities: ['pressao', 'escudo', 'universitarios'] });

    const [q1, q2] = await Promise.all([
      c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'question'),
      c2.waitFor((m) => m.type === 'room_state' && m.state.phase === 'question'),
    ]);

    // CRITICAL ANTI-CHEAT: recursive key audit on full room_state during question phase
    assertNoSecretKeys(q1.state, 'c1.questionState');
    assertNoSecretKeys(q2.state, 'c2.questionState');
    assert.equal(q1.state.lastRoundResult, null);
    assert.equal(q1.state.question.options.length, 4);

    // Wait past the round deadline without answering, then attempt to submit late answer
    await sleep(270);
    const errIdx = c1.messages.length;
    c1.send({ type: 'submit_answer', roomId, optionIndex: 0 });
    const errMsg = await c1.waitForNext((m) => m.type === 'error', errIdx, 2000, 'deadline error');
    assert.equal(errMsg.type, 'error');
    assert.ok(typeof errMsg.message === 'string' && errMsg.message.length > 0);
  } finally {
    await Promise.all([c1.close(), c2.close()]);
    await appServer.stop();
  }
});

// ============================================================================
// 3. Tactical Abilities (nevoa, pressao, escudo, cartas, universitarios)
// ============================================================================
test('Tactical abilities: nevoa, pressao, escudo (sabotage block + score protection), cartas, universitarios', () => {
  const repo = createRepository(':memory:');
  try {
    repo.initDb();
    const p1 = repo.getOrCreatePlayer('Tactician1');
    const p2 = repo.getOrCreatePlayer('Tactician2');

    const createActiveDuelRoom = (loadout1, loadout2) => {
      const room = new MatchRoom({
        code: 'TEST',
        mode: 'duel_1v1',
        totalRounds: 3,
        hostId: p1.id,
        repository: repo,
        timers: {
          prepMs: 5000,
          roundTimeMs: 10000,
          abilityWindowMs: 6000,
          roundResultMs: 5000,
          decisiveChoiceMs: 5000,
        },
      });
      room.addPlayer(p1);
      room.addPlayer(p2);
      assert.equal(room.startMatch(p1.id).ok, true);
      assert.equal(room.selectLoadout(p1.id, loadout1).ok, true);
      assert.equal(room.selectLoadout(p2.id, loadout2).ok, true);
      assert.equal(room.phase, 'question');
      return room;
    };

    // --- 3A. nevoa + cartas + universitarios ---
    {
      const room = createActiveDuelRoom(
        ['nevoa', 'cartas', 'universitarios'],
        ['pressao', 'escudo', 'cartas']
      );
      try {
        const beforeDeadlineP2 = room.getStateForPlayer(p2.id).roundEffects.effectiveDeadlineAt;
        const nevoaRes = room.useAbility(p1.id, { abilityId: 'nevoa', targetId: p2.id });
        assert.equal(nevoaRes.ok, true);
        assert.equal(nevoaRes.blocked, false);

        const p2Effects = room.getStateForPlayer(p2.id).roundEffects;
        assert.ok(
          Number.isInteger(p2Effects.fogHiddenIndex) && p2Effects.fogHiddenIndex >= 0 && p2Effects.fogHiddenIndex <= 3,
          'nevoa must hide 1 option on target'
        );
        assert.ok(
          p2Effects.effectiveDeadlineAt < beforeDeadlineP2 - 1000,
          'nevoa must reduce opponent remaining time'
        );

        // Target cannot submit the fog-hidden option
        const foggedSubmit = room.submitAnswer(p2.id, p2Effects.fogHiddenIndex);
        assert.equal(foggedSubmit.ok, false);

        // cartas eliminates 2 wrong options
        const correctIdx = room.roundState.question.correctIndex;
        const cartasRes = room.useAbility(p1.id, { abilityId: 'cartas' });
        assert.equal(cartasRes.ok, true);
        const p1EffectsAfterCartas = room.getStateForPlayer(p1.id).roundEffects;
        assert.equal(p1EffectsAfterCartas.eliminatedOptions.length, 2);
        assert.ok(!p1EffectsAfterCartas.eliminatedOptions.includes(correctIdx), 'cartas must never eliminate correct answer');

        // universitarios returns poll percentages summing to 100
        const univRes = room.useAbility(p1.id, { abilityId: 'universitarios' });
        assert.equal(univRes.ok, true);
        const poll = room.getStateForPlayer(p1.id).roundEffects.pollPercentages;
        assert.ok(Array.isArray(poll) && poll.length === 4);
        assert.equal(poll.reduce((a, b) => a + b, 0), 100);
        assert.ok(poll[correctIdx] >= 40, 'universitarios poll should be biased toward correct answer');
      } finally {
        room.destroy();
      }
    }

    // --- 3B. pressao locks opponent abilities ---
    {
      const room = createActiveDuelRoom(
        ['pressao', 'escudo', 'cartas'],
        ['nevoa', 'cartas', 'universitarios']
      );
      try {
        const pressaoRes = room.useAbility(p1.id, { abilityId: 'pressao', targetId: p2.id });
        assert.equal(pressaoRes.ok, true);
        assert.equal(pressaoRes.blocked, false);

        const p2Effects = room.getStateForPlayer(p2.id).roundEffects;
        assert.equal(p2Effects.abilitiesLocked, true);
        assert.equal(p2Effects.pressureApplied, true);

        const blockedAbility = room.useAbility(p2.id, { abilityId: 'cartas' });
        assert.equal(blockedAbility.ok, false, 'Opponent abilities must be locked by pressao');
      } finally {
        room.destroy();
      }
    }

    // --- 3C. escudo blocks sabotage ---
    {
      const room = createActiveDuelRoom(
        ['nevoa', 'pressao', 'cartas'],
        ['escudo', 'cartas', 'universitarios']
      );
      try {
        assert.equal(room.useAbility(p2.id, { abilityId: 'escudo' }).ok, true);
        assert.equal(room.getStateForPlayer(p2.id).roundEffects.shieldActive, true);

        const sabotageRes = room.useAbility(p1.id, { abilityId: 'nevoa', targetId: p2.id });
        assert.equal(sabotageRes.ok, true);
        assert.equal(sabotageRes.blocked, true, 'escudo must block incoming sabotage');

        const p2Effects = room.getStateForPlayer(p2.id).roundEffects;
        assert.equal(p2Effects.fogHiddenIndex, null);
        assert.equal(p2Effects.shieldActive, false);
      } finally {
        room.destroy();
      }
    }

    // --- 3D. escudo protects score on wrong answer ---
    {
      const room = createActiveDuelRoom(
        ['escudo', 'cartas', 'universitarios'],
        ['nevoa', 'pressao', 'cartas']
      );
      try {
        // Give p1 an existing score so penalty would otherwise apply
        room.players.get(p1.id).score = 5000;
        const correctIdx = room.roundState.question.correctIndex;
        const wrongIdx = (correctIdx + 1) % 4;

        assert.equal(room.useAbility(p1.id, { abilityId: 'escudo' }).ok, true);
        assert.equal(room.submitAnswer(p1.id, wrongIdx).ok, true);
        assert.equal(room.submitAnswer(p2.id, correctIdx).ok, true);

        assert.equal(room.phase, 'round_result');
        const p1Result = room.lastRoundResult.results.find((r) => r.playerId === p1.id);
        assert.equal(p1Result.isCorrect, false);
        assert.equal(p1Result.shieldSaved, true, 'escudo should mark shieldSaved on wrong answer');
        assert.equal(p1Result.scoreDelta, 0, 'escudo should prevent point loss on wrong answer');
        assert.equal(p1Result.newScore, 5000);
      } finally {
        room.destroy();
      }
    }
  } finally {
    repo.close();
  }
});

// ============================================================================
// 4. Full 1v1 Duel E2E over HTTP + WebSocket + SQLite Persistence + Leaderboard
// ============================================================================
test('Full 1v1 Duel E2E over HTTP + WS with decisive_choice (risk vs guarantee) and SQLite/ELO persistence', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: FAST_TIMERS,
  });
  const { url, wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await Promise.all([c1.connect(), c2.connect()]);

    c1.send({ type: 'auth', username: 'DuelAlpha' });
    c2.send({ type: 'auth', username: 'DuelBeta' });
    const [auth1, auth2] = await Promise.all([
      c1.waitFor((m) => m.type === 'auth_ok'),
      c2.waitFor((m) => m.type === 'auth_ok'),
    ]);
    assert.equal(auth1.player.elo, 1000);
    assert.equal(auth2.player.elo, 1000);

    // Create room (3 rounds -> rounds 1, 2, then decisive_choice before round 3)
    c1.send({ type: 'create_room', mode: 'duel_1v1', totalRounds: 3 });
    const lobby1 = await c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'lobby');
    const { roomId, code } = lobby1.state;

    // Join room by code
    c2.send({ type: 'join_room', code });
    await c2.waitFor((m) => m.type === 'room_state' && m.state.players.length === 2);

    // Start match -> prep phase
    c1.send({ type: 'start_match', roomId });
    await Promise.all([
      c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'prep'),
      c2.waitFor((m) => m.type === 'room_state' && m.state.phase === 'prep'),
    ]);

    // Select loadouts
    c1.send({ type: 'select_loadout', roomId, abilities: ['cartas', 'escudo', 'nevoa'] });
    c2.send({ type: 'select_loadout', roomId, abilities: ['universitarios', 'pressao', 'escudo'] });

    const room = appServer.roomManager.getRoom(roomId);

    // Play rounds 1 and 2
    for (let roundNum = 1; roundNum <= 2; roundNum += 1) {
      const idx1 = c1.messages.length;
      const idx2 = c2.messages.length;
      await Promise.all([
        c1.waitForNext(
          (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === roundNum,
          0
        ),
        c2.waitForNext(
          (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === roundNum,
          0
        ),
      ]);

      const correctIdx = room.roundState.question.correctIndex;
      const wrongIdx = (correctIdx + 1) % 4;

      if (roundNum === 1) {
        // Test ability use over real WS in round 1
        c1.send({ type: 'use_ability', roomId, abilityId: 'cartas' });
        await c1.waitForNext(
          (m) => m.type === 'room_state' && m.state.roundEffects?.eliminatedOptions?.length === 2,
          idx1
        );
      }

      // Alpha answers correctly, Beta answers wrongly so Alpha clearly wins
      c1.send({ type: 'submit_answer', roomId, optionIndex: correctIdx });
      c2.send({ type: 'submit_answer', roomId, optionIndex: wrongIdx });

      await Promise.all([
        c1.waitForNext(
          (m) => m.type === 'room_state' && m.state.phase === 'round_result' && m.state.currentRound === roundNum,
          idx1
        ),
        c2.waitForNext(
          (m) => m.type === 'room_state' && m.state.phase === 'round_result' && m.state.currentRound === roundNum,
          idx2
        ),
      ]);
    }

    // Decisive choice phase ("Pergunta do Milhão")
    await Promise.all([
      c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'decisive_choice'),
      c2.waitFor((m) => m.type === 'room_state' && m.state.phase === 'decisive_choice'),
    ]);

    // Alpha chooses 'risk', Beta chooses 'guarantee'
    c1.send({ type: 'decisive_choice', roomId, decision: 'risk' });
    c2.send({ type: 'decisive_choice', roomId, decision: 'guarantee' });

    // Round 3 (decisive) starts with only Alpha active
    const r3Msg = await c1.waitFor(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 3
    );
    assert.equal(r3Msg.state.question.isDecisive, true);
    assert.equal(r3Msg.state.me.isActiveThisRound, true);

    const finalCorrectIdx = room.roundState.question.correctIndex;
    c1.send({ type: 'submit_answer', roomId, optionIndex: finalCorrectIdx });

    // Wait for match finished
    const [fin1, fin2] = await Promise.all([
      c1.waitFor((m) => m.type === 'room_state' && m.state.phase === 'finished'),
      c2.waitFor((m) => m.type === 'room_state' && m.state.phase === 'finished'),
    ]);

    assert.equal(fin1.state.finalSummary.winnerId, auth1.player.id);
    assert.equal(fin2.state.finalSummary.standings.length, 2);
    const alphaStanding = fin1.state.finalSummary.standings.find((s) => s.id === auth1.player.id);
    const betaStanding = fin1.state.finalSummary.standings.find((s) => s.id === auth2.player.id);
    assert.ok(alphaStanding.eloDelta > 0, 'Winner should gain ELO');
    assert.ok(betaStanding.eloDelta < 0, 'Loser should lose ELO');

    // Verify SQLite persistence in matches, match_players, match_rounds
    const matchRow = appServer.repository.db.prepare('SELECT * FROM matches WHERE id = ?').get(roomId);
    assert.ok(matchRow, 'Match must be persisted in SQLite matches table');
    assert.equal(matchRow.winner_id, auth1.player.id);
    assert.equal(matchRow.mode, 'duel_1v1');

    const mpRows = appServer.repository.db
      .prepare('SELECT * FROM match_players WHERE match_id = ? ORDER BY final_rank ASC')
      .all(roomId);
    assert.equal(mpRows.length, 2);
    assert.equal(mpRows[0].player_id, auth1.player.id);
    assert.equal(mpRows[0].final_rank, 1);
    assert.equal(mpRows[1].player_id, auth2.player.id);
    assert.equal(mpRows[1].final_rank, 2);

    const mrRows = appServer.repository.db
      .prepare('SELECT * FROM match_rounds WHERE match_id = ? ORDER BY round_number ASC')
      .all(roomId);
    assert.equal(mrRows.length, 3);
    assert.equal(mrRows[2].is_decisive, 1);

    // Verify GET /api/leaderboard reflects updated ELO
    const lbRes = await fetch(`${url}/api/leaderboard`);
    assert.equal(lbRes.status, 200);
    const leaderboard = await lbRes.json();
    assert.equal(leaderboard.length, 2);
    assert.equal(leaderboard[0].username, 'DuelAlpha');
    assert.ok(leaderboard[0].elo > 1000);
    assert.equal(leaderboard[0].wins, 1);
    assert.equal(leaderboard[1].username, 'DuelBeta');
    assert.ok(leaderboard[1].elo < 1000);
    assert.equal(leaderboard[1].losses, 1);

    // Verify GET /api/players/:username/stats
    const statsRes = await fetch(`${url}/api/players/DuelAlpha/stats`);
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.player.username, 'DuelAlpha');
    assert.equal(stats.recentMatches.length, 1);
    assert.equal(stats.recentMatches[0].matchId, roomId);
  } finally {
    await Promise.all([c1.close(), c2.close()]);
    await appServer.stop();
  }
});

// ============================================================================
// 5. Full 4-Player Elimination E2E (1 Human + 3 Bots)
// ============================================================================
test('Full 4-player Elimination E2E (1 human + 3 bots): eliminates players each round until a winner is crowned', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: FAST_TIMERS,
  });
  const { wsUrl } = await appServer.start();
  const human = new WsTestClient(wsUrl);

  try {
    await human.connect();
    human.send({ type: 'auth', username: 'SurvivorHero' });
    const authMsg = await human.waitFor((m) => m.type === 'auth_ok');

    human.send({ type: 'create_room', mode: 'elimination', totalRounds: 6 });
    const lobbyMsg = await human.waitFor((m) => m.type === 'room_state' && m.state.phase === 'lobby');
    const roomId = lobbyMsg.state.roomId;

    // Add 3 bots
    for (let i = 0; i < 3; i += 1) {
      human.send({ type: 'add_bot', roomId });
    }
    const fullLobby = await human.waitFor(
      (m) => m.type === 'room_state' && m.state.phase === 'lobby' && m.state.players.length === 4
    );
    assert.equal(fullLobby.state.players.filter((p) => p.isBot).length, 3);

    human.send({ type: 'start_match', roomId });
    await human.waitFor((m) => m.type === 'room_state' && m.state.phase === 'prep');
    human.send({ type: 'select_loadout', roomId, abilities: ['escudo', 'cartas', 'universitarios'] });

    const room = appServer.roomManager.getRoom(roomId);
    const seenAnsweredRounds = new Set();
    let finishedState = null;

    // Drive human answers until match reaches 'finished'
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const latest = human.latestRoomState();
      if (latest?.phase === 'finished') {
        finishedState = latest;
        break;
      }
      if (
        latest?.phase === 'question' &&
        !seenAnsweredRounds.has(latest.currentRound) &&
        latest.me?.isActiveThisRound &&
        !latest.me?.hasAnswered &&
        room.roundState
      ) {
        seenAnsweredRounds.add(latest.currentRound);
        const eff = latest.roundEffects || {};
        const correctIdx = room.roundState.question.correctIndex;
        const choice =
          eff.fogHiddenIndex !== correctIdx && !(eff.eliminatedOptions || []).includes(correctIdx)
            ? correctIdx
            : [0, 1, 2, 3].find((i) => i !== eff.fogHiddenIndex && !(eff.eliminatedOptions || []).includes(i));
        human.send({ type: 'submit_answer', roomId, optionIndex: choice });
      } else if (latest?.phase === 'decisive_choice' && !latest.me?.eliminated && !latest.me?.decisiveChoice) {
        human.send({ type: 'decisive_choice', roomId, decision: 'risk' });
      }
      await sleep(25);
    }

    assert.ok(finishedState, '4-player elimination match must reach finished phase');
    assert.equal(finishedState.finalSummary.standings.length, 4);

    // At least 3 players must have been eliminated across the match so 1 winner is crowned
    const eliminatedCount = finishedState.finalSummary.standings.filter((s) => s.eliminated).length;
    assert.ok(eliminatedCount >= 3, `Expected at least 3 eliminated players, got ${eliminatedCount}`);
    assert.equal(finishedState.finalSummary.standings[0].finalRank, 1);
    assert.equal(finishedState.finalSummary.standings[0].eliminated, false);

    // Verify every round in roundHistory eliminated at least 1 player
    assert.ok(room.roundHistory.length >= 1);
    for (const rh of room.roundHistory) {
      assert.ok(rh.eliminatedIds.length >= 1, `Round ${rh.roundNumber} should eliminate at least 1 player`);
    }

    // Verify bots (negative IDs) are skipped in match_players, only human persisted
    const mpRows = appServer.repository.db
      .prepare('SELECT * FROM match_players WHERE match_id = ?')
      .all(roomId);
    assert.equal(mpRows.length, 1);
    assert.equal(mpRows[0].player_id, authMsg.player.id);
  } finally {
    await human.close();
    await appServer.stop();
  }
});

// ============================================================================
// 6. Static Frontend Assets, REST API & WS Protocol Consistency Check
// ============================================================================
test('Static frontend assets return 200, REST endpoints work, and WS message types in app.js match server/MatchRoom', async () => {
  const appServer = createAppServer({ dbPath: ':memory:', port: 0, allowTestAuth: true, timers: FAST_TIMERS });
  const { url } = await appServer.start();

  try {
    // Static frontend & PWA files
    for (const assetPath of [
      '/',
      '/styles.css',
      '/js/app.js',
      '/js/sound.js',
      '/manifest.webmanifest',
      '/sw.js',
      '/icons/icon.svg',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/icons/apple-touch-icon.png',
    ]) {
      const res = await fetch(`${url}${assetPath}`);
      assert.equal(res.status, 200, `Expected 200 for ${assetPath}, got ${res.status}`);
      const buf = await res.arrayBuffer();
      assert.ok(buf.byteLength > 50, `Expected non-empty content for ${assetPath}`);
    }

    // REST endpoints
    const health = await (await fetch(`${url}/api/health`)).json();
    assert.deepEqual(health, { ok: true });

    const abilities = await (await fetch(`${url}/api/abilities`)).json();
    assert.deepEqual(Object.keys(abilities).sort(), ['cartas', 'escudo', 'nevoa', 'pressao', 'universitarios']);

    const modes = await (await fetch(`${url}/api/modes`)).json();
    assert.deepEqual(Object.keys(modes).sort(), ['duel_1v1', 'elimination', 'solo', 'themed']);

    const categories = await (await fetch(`${url}/api/categories`)).json();
    assert.equal(categories.length, 16);
    assert.ok(
      categories.some((c) => c.category === 'Estatuto das GCM (Lei 13.022)' && c.count === 60),
      'Expected /api/categories to include Estatuto das GCM (Lei 13.022) with 60 questions'
    );
    assert.ok(
      categories.some((c) => c.category === 'Constituição Federal (CF/88)' && c.count === 60),
      'Expected /api/categories to include Constituição Federal (CF/88) with 60 questions'
    );
    assert.ok(
      categories.some((c) => c.category === 'Código de Ética (Dec. 1.171)' && c.count === 60),
      'Expected /api/categories to include Código de Ética (Dec. 1.171) with 60 questions'
    );

    const rooms = await (await fetch(`${url}/api/rooms`)).json();
    assert.ok(Array.isArray(rooms));

    // POST /api/players validation
    const badPlayerRes = await fetch(`${url}/api/players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'A' }),
    });
    assert.equal(badPlayerRes.status, 400);

    const goodPlayerRes = await fetch(`${url}/api/players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'RestPlayer' }),
    });
    assert.equal(goodPlayerRes.status, 200);
    const createdPlayer = await goodPlayerRes.json();
    assert.equal(createdPlayer.username, 'RestPlayer');

    // Cross-check WS message types used in public/js/app.js against src/server.js & src/game/RoomManager.js
    const [appJs, serverJs, roomManagerJs, matchRoomJs] = await Promise.all([
      fs.readFile(path.join(ROOT_DIR, 'public/js/app.js'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/server.js'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/game/RoomManager.js'), 'utf8'),
      fs.readFile(path.join(ROOT_DIR, 'src/game/MatchRoom.js'), 'utf8'),
    ]);

    const backendSource = `${serverJs}\n${roomManagerJs}\n${matchRoomJs}`;

    // Extract client->server types sent via wsSend({ type: '...' }) or payload = { type: '...' }
    const clientSentTypes = new Set();
    for (const match of appJs.matchAll(/type:\s*'([a-z_]+)'/g)) {
      clientSentTypes.add(match[1]);
    }
    assert.ok(clientSentTypes.size >= 8, 'Expected at least 8 client->server WS message types in app.js');
    assert.ok(clientSentTypes.has('start_solo'), 'Expected app.js to send start_solo WS message');
    assert.ok(clientSentTypes.has('stop_solo'), 'Expected app.js to send stop_solo WS message');

    for (const msgType of clientSentTypes) {
      assert.ok(
        backendSource.includes(`'${msgType}'`),
        `Client WS message type "${msgType}" in public/js/app.js is not handled in server.js/RoomManager.js`
      );
    }

    // Extract server->client types handled in handleServerMessage switch(msg.type)
    const handleFnMatch = appJs.match(/function handleServerMessage\(msg\)\s*\{[\s\S]*?\n\}/);
    assert.ok(handleFnMatch, 'Could not locate handleServerMessage in public/js/app.js');
    const clientHandledTypes = new Set();
    for (const match of handleFnMatch[0].matchAll(/case\s+'([a-z_]+)':/g)) {
      clientHandledTypes.add(match[1]);
    }
    assert.ok(clientHandledTypes.size >= 5, 'Expected at least 5 server->client WS message types in app.js');

    for (const msgType of clientHandledTypes) {
      assert.ok(
        backendSource.includes(`'${msgType}'`),
        `Frontend handled WS message type "${msgType}" is never emitted by server.js/RoomManager.js`
      );
    }
  } finally {
    await appServer.stop();
  }
});

// ============================================================================
// 7. Exclusive Google OAuth Enforcement & Cookie-Based WS Auth
// ============================================================================
test('Google OAuth exclusive enforcement: blocks nickname login and authenticates via Google session cookie', async () => {
  const appServer = createAppServer({ dbPath: ':memory:', port: 0, timers: FAST_TIMERS });
  const { url, wsUrl } = await appServer.start();

  try {
    // 1. Direct nickname login via POST /api/players is blocked (403)
    const blockedRes = await fetch(`${url}/api/players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Hacker' }),
    });
    assert.equal(blockedRes.status, 403);

    // 2. GET /api/me returns unauthenticated when no cookie is present
    const meAnon = await (await fetch(`${url}/api/me`)).json();
    assert.equal(meAnon.authenticated, false);
    assert.equal(meAnon.player, null);

    // 3. Upsert Google player & create SQLite session cookie
    const googlePlayer = appServer.repository.upsertGooglePlayer({
      googleId: 'google-sub-12345',
      email: 'felipe@example.com',
      name: 'Felipe Lima',
      avatarUrl: 'https://example.com/avatar.png',
    });
    const sessionToken = appServer.repository.createSession(googlePlayer.id);
    const cookieHeader = `ddr_session=${sessionToken}`;

    // 4. GET /api/me with valid cookie returns authenticated Google player
    const meAuthed = await (
      await fetch(`${url}/api/me`, { headers: { Cookie: cookieHeader } })
    ).json();
    assert.equal(meAuthed.authenticated, true);
    assert.equal(meAuthed.player.username, 'Felipe Lima');
    assert.equal(meAuthed.player.email, 'felipe@example.com');

    // 5. WebSocket with valid session cookie automatically sends auth_ok
    const wsAuthed = new WebSocket(wsUrl, { headers: { Cookie: cookieHeader } });
    const authOkMsg = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout waiting for auth_ok')), 3000);
      wsAuthed.on('message', (data) => {
        clearTimeout(timer);
        resolve(JSON.parse(data.toString('utf8')));
      });
      wsAuthed.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    assert.equal(authOkMsg.type, 'auth_ok');
    assert.equal(authOkMsg.player.id, googlePlayer.id);
    wsAuthed.close();
  } finally {
    await appServer.stop();
  }
});

// ============================================================================
// 8. Single-Player Mode (Solo — Escada do Milhão) E2E
// ============================================================================
test('Single-Player Mode (solo): immediate start, abilities, escudo save, stop_solo cash-out, wrong-answer fallback, and full 12-round decisive_choice run', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: {
      ...FAST_TIMERS,
      roundTimeMs: 4000,
      roundResultMs: 60,
      decisiveChoiceMs: 2000,
    },
  });
  const { url, wsUrl } = await appServer.start();
  const client = new WsTestClient(wsUrl);

  try {
    await client.connect();
    client.send({ type: 'auth', username: 'SoloHero' });
    const authMsg = await client.waitFor((m) => m.type === 'auth_ok');
    const playerId = authMsg.player.id;
    assert.equal(authMsg.player.elo, 1000);

    // ------------------------------------------------------------------------
    // Run A: Start solo -> abilities -> escudo absorbs wrong -> stop_solo cash-out
    // ------------------------------------------------------------------------
    let cursor = client.messages.length;
    client.send({ type: 'start_solo' });
    const r1Msg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 1,
      cursor,
      3000,
      'solo round 1 question'
    );
    const roomIdA = r1Msg.state.roomId;
    assert.equal(r1Msg.state.mode, 'solo');
    assert.equal(r1Msg.state.totalRounds, 12);
    assert.deepEqual(r1Msg.state.me.loadout, ['escudo', 'cartas', 'universitarios']);
    assert.ok(Array.isArray(r1Msg.state.soloLadder) && r1Msg.state.soloLadder.length === 12);
    assertNoSecretKeys(r1Msg.state, 'solo.r1.questionState');

    // Solo room must NOT appear in GET /api/rooms
    const publicRooms = await (await fetch(`${url}/api/rooms`)).json();
    assert.ok(
      !publicRooms.some((r) => r.roomId === roomIdA || r.id === roomIdA),
      'Solo room must not be listed in GET /api/rooms'
    );

    // Offensive abilities (nevoa, pressao) must be rejected in solo mode
    for (const badAbility of ['nevoa', 'pressao']) {
      const errCursor = client.messages.length;
      client.send({ type: 'use_ability', roomId: roomIdA, abilityId: badAbility });
      const errMsg = await client.waitForNext((m) => m.type === 'error', errCursor, 2000, `${badAbility} error`);
      assert.equal(errMsg.type, 'error');
    }

    // cartas & universitarios work properly in solo mode
    const roomA = appServer.roomManager.getRoom(roomIdA);
    const r1CorrectIdx = roomA.roundState.question.correctIndex;

    cursor = client.messages.length;
    client.send({ type: 'use_ability', roomId: roomIdA, abilityId: 'cartas' });
    const afterCartas = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roundEffects?.eliminatedOptions?.length === 2,
      cursor,
      2000,
      'solo cartas effect'
    );
    assert.ok(!afterCartas.state.roundEffects.eliminatedOptions.includes(r1CorrectIdx));

    cursor = client.messages.length;
    client.send({ type: 'use_ability', roomId: roomIdA, abilityId: 'universitarios' });
    const afterUniv = await client.waitForNext(
      (m) => m.type === 'room_state' && Array.isArray(m.state.roundEffects?.pollPercentages),
      cursor,
      2000,
      'solo universitarios effect'
    );
    assert.equal(afterUniv.state.roundEffects.pollPercentages.length, 4);
    assert.equal(
      afterUniv.state.roundEffects.pollPercentages.reduce((a, b) => a + b, 0),
      100
    );

    // Answer Round 1 correctly -> advance to Round 2
    cursor = client.messages.length;
    client.send({ type: 'submit_answer', roomId: roomIdA, optionIndex: r1CorrectIdx });
    const r2Msg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      3000,
      'solo round 2 question'
    );
    const scoreAfterR1 = r2Msg.state.me.score;
    assert.ok(scoreAfterR1 >= 1000, `Expected score >= 1000 after Round 1, got ${scoreAfterR1}`);

    // Round 2: activate escudo and submit WRONG answer -> absorbed, score intact, continues to Round 3
    cursor = client.messages.length;
    client.send({ type: 'use_ability', roomId: roomIdA, abilityId: 'escudo' });
    await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roundEffects?.shieldActive === true,
      cursor,
      2000,
      'solo escudo active'
    );

    const r2CorrectIdx = roomA.roundState.question.correctIndex;
    const r2WrongIdx = (r2CorrectIdx + 1) % 4;
    cursor = client.messages.length;
    client.send({ type: 'submit_answer', roomId: roomIdA, optionIndex: r2WrongIdx });

    const r2Result = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'round_result' && m.state.currentRound === 2,
      cursor,
      3000,
      'solo round 2 result'
    );
    const r2MeRes = r2Result.state.lastRoundResult.results.find((r) => r.playerId === playerId);
    assert.equal(r2MeRes.isCorrect, false);
    assert.equal(r2MeRes.shieldSaved, true, 'escudo must absorb wrong answer in solo');
    assert.equal(r2MeRes.scoreDelta, 0, 'escudo must prevent point loss in solo');
    assert.equal(r2MeRes.newScore, scoreAfterR1);

    const r3Msg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 3,
      cursor,
      3000,
      'solo round 3 after escudo save'
    );
    assert.equal(r3Msg.state.me.score, scoreAfterR1);

    // Cash out via stop_solo in Round 3
    cursor = client.messages.length;
    client.send({ type: 'stop_solo', roomId: roomIdA });
    const finA = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === roomIdA && m.state.phase === 'finished',
      cursor,
      3000,
      'solo run A finished'
    );
    assert.equal(finA.state.finalSummary.soloSummary.stoppedEarly, true);
    assert.equal(finA.state.finalSummary.soloSummary.finalScore, scoreAfterR1);

    // Verify SQLite persistence & ELO neutrality
    const matchRowA = appServer.repository.db.prepare('SELECT * FROM matches WHERE id = ?').get(roomIdA);
    assert.ok(matchRowA, 'Solo match must be persisted in matches table');
    assert.equal(matchRowA.mode, 'solo');

    const mpRowA = appServer.repository.db
      .prepare('SELECT * FROM match_players WHERE match_id = ? AND player_id = ?')
      .get(roomIdA, playerId);
    assert.ok(mpRowA, 'Solo player must be persisted in match_players');
    assert.equal(mpRowA.elo_delta, 0);
    assert.equal(mpRowA.score, scoreAfterR1);

    const playerRowA = appServer.repository.db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
    assert.equal(playerRowA.elo, 1000, 'Solo mode must not modify PvP ELO');
    assert.equal(playerRowA.wins, 0, 'Solo mode must not modify PvP wins');
    assert.equal(playerRowA.losses, 0, 'Solo mode must not modify PvP losses');

    // Verify GET /api/leaderboard/solo
    const soloLbRes1 = await fetch(`${url}/api/leaderboard/solo`);
    assert.equal(soloLbRes1.status, 200);
    const soloLb1 = await soloLbRes1.json();
    assert.equal(soloLb1.length, 1);
    assert.equal(soloLb1[0].username, 'SoloHero');
    assert.equal(soloLb1[0].best_score, scoreAfterR1);
    assert.equal(soloLb1[0].solo_games, 1);

    // ------------------------------------------------------------------------
    // Run B: Wrong answer without escudo ends solo run with fallback prize
    // ------------------------------------------------------------------------
    cursor = client.messages.length;
    client.send({ type: 'start_solo' });
    const r1BMsg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId !== roomIdA && m.state.phase === 'question' && m.state.currentRound === 1,
      cursor,
      3000,
      'solo run B round 1'
    );
    const roomIdB = r1BMsg.state.roomId;
    const roomB = appServer.roomManager.getRoom(roomIdB);

    // Answer Round 1 correctly so we have a positive score to fall back from
    cursor = client.messages.length;
    client.send({ type: 'submit_answer', roomId: roomIdB, optionIndex: roomB.roundState.question.correctIndex });
    const r2BMsg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === roomIdB && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      3000,
      'solo run B round 2'
    );
    const scoreBeforeFail = r2BMsg.state.me.score;
    assert.ok(scoreBeforeFail >= 1000);

    // Answer Round 2 WRONGLY without escudo -> ends solo run with fallback prize
    const r2BWrongIdx = (roomB.roundState.question.correctIndex + 1) % 4;
    cursor = client.messages.length;
    client.send({ type: 'submit_answer', roomId: roomIdB, optionIndex: r2BWrongIdx });
    const finB = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === roomIdB && m.state.phase === 'finished',
      cursor,
      3000,
      'solo run B finished after wrong answer'
    );
    const expectedFallback = Math.round(scoreBeforeFail * 0.5);
    assert.equal(finB.state.finalSummary.soloSummary.stoppedEarly, false);
    assert.equal(finB.state.finalSummary.soloSummary.reachedMillion, false);
    assert.equal(finB.state.finalSummary.soloSummary.finalScore, expectedFallback);
    assert.equal(finB.state.me.score, expectedFallback);

    // ------------------------------------------------------------------------
    // Run C: Full 12-round solo run reaches decisive_choice before Round 12 & finishes
    // ------------------------------------------------------------------------
    cursor = client.messages.length;
    client.send({ type: 'start_solo' });
    const r1CMsg = await client.waitForNext(
      (m) =>
        m.type === 'room_state' &&
        m.state.roomId !== roomIdA &&
        m.state.roomId !== roomIdB &&
        m.state.phase === 'question' &&
        m.state.currentRound === 1,
      cursor,
      3000,
      'solo run C round 1'
    );
    const roomIdC = r1CMsg.state.roomId;
    const roomC = appServer.roomManager.getRoom(roomIdC);

    // Play Rounds 1..11 answering correctly
    for (let roundNum = 1; roundNum <= 11; roundNum += 1) {
      if (roundNum > 1) {
        const qMsg = await client.waitForNext(
          (m) =>
            m.type === 'room_state' &&
            m.state.roomId === roomIdC &&
            m.state.phase === 'question' &&
            m.state.currentRound === roundNum,
          cursor,
          3000,
          `solo run C round ${roundNum}`
        );
        if (roundNum >= 5) {
          assert.equal(qMsg.state.soloCheckpointReached, true, 'Checkpoint 1 should be reached after Round 4');
        }
        if (roundNum >= 5 && roundNum <= 8) {
          assert.equal(qMsg.state.soloCheckpointScore, 10000, 'Checkpoint 1 score should be 10000');
        }
        if (roundNum >= 9) {
          assert.equal(qMsg.state.soloCheckpointScore, 100000, 'Checkpoint 2 score should be 100000 after Round 8');
        }
      }
      const correctIdx = roomC.roundState.question.correctIndex;
      cursor = client.messages.length;
      client.send({ type: 'submit_answer', roomId: roomIdC, optionIndex: correctIdx });
    }

    // Must enter decisive_choice before Round 12
    const decisiveMsg = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === roomIdC && m.state.phase === 'decisive_choice',
      cursor,
      3000,
      'solo run C decisive_choice'
    );
    assert.equal(decisiveMsg.state.soloCheckpointReached, true);
    assert.equal(decisiveMsg.state.soloCheckpointScore, 100000);

    cursor = client.messages.length;
    client.send({ type: 'decisive_choice', roomId: roomIdC, decision: 'risk' });

    const r12CMsg = await client.waitForNext(
      (m) =>
        m.type === 'room_state' &&
        m.state.roomId === roomIdC &&
        m.state.phase === 'question' &&
        m.state.currentRound === 12,
      cursor,
      3000,
      'solo run C round 12'
    );
    assert.equal(r12CMsg.state.question.isDecisive, true);

    cursor = client.messages.length;
    client.send({ type: 'submit_answer', roomId: roomIdC, optionIndex: roomC.roundState.question.correctIndex });

    const finC = await client.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === roomIdC && m.state.phase === 'finished',
      cursor,
      3000,
      'solo run C finished'
    );
    assert.equal(finC.state.finalSummary.soloSummary.reachedMillion, true);
    assert.equal(finC.state.finalSummary.soloSummary.checkpointReached, true);
    assert.equal(finC.state.finalSummary.soloSummary.checkpointScore, 100000);
    assert.equal(finC.state.finalSummary.soloSummary.roundsCompleted, 12);
    assert.ok(finC.state.finalSummary.soloSummary.finalScore >= 1_000_000);

    // Final check: solo leaderboard updated, PvP ELO still 1000
    const soloLb2 = await (await fetch(`${url}/api/leaderboard/solo`)).json();
    assert.equal(soloLb2.length, 1);
    assert.equal(soloLb2[0].username, 'SoloHero');
    assert.equal(soloLb2[0].best_score, finC.state.finalSummary.soloSummary.finalScore);
    assert.equal(soloLb2[0].solo_games, 3);

    const playerRowFinal = appServer.repository.db.prepare('SELECT * FROM players WHERE id = ?').get(playerId);
    assert.equal(playerRowFinal.elo, 1000);
    assert.equal(playerRowFinal.wins, 0);
    assert.equal(playerRowFinal.losses, 0);
  } finally {
    await client.close();
    await appServer.stop();
  }
});

// ============================================================================
// 9. Admin Panel (Owner: felipelima85@gmail.com) E2E
// ============================================================================
test('Admin Panel: restricts /api/admin/* to owner felipelima85@gmail.com and supports CRUD, players, rooms & matches', async () => {
  const appServer = createAppServer({ dbPath: ':memory:', port: 0, timers: FAST_TIMERS });
  const { url } = await appServer.start();

  try {
    // 1. Static admin page & assets are served
    const adminPageRes = await fetch(`${url}/admin`);
    assert.equal(adminPageRes.status, 200);
    const adminHtml = await adminPageRes.text();
    assert.ok(adminHtml.includes('Painel Administrativo'));

    // 2. Unauthenticated requests to /api/admin/* return 401
    const unauthRes = await fetch(`${url}/api/admin/overview`);
    assert.equal(unauthRes.status, 401);

    // 3. Regular authenticated user gets isAdmin=false and 403 on /api/admin/*
    const regularUser = appServer.repository.upsertGooglePlayer({
      googleId: 'google-regular-001',
      email: 'jogador@example.com',
      name: 'Jogador Comum',
    });
    const regularToken = appServer.repository.createSession(regularUser.id);
    const regularCookie = `ddr_session=${regularToken}`;

    const regularMe = await (await fetch(`${url}/api/me`, { headers: { Cookie: regularCookie } })).json();
    assert.equal(regularMe.authenticated, true);
    assert.equal(regularMe.isAdmin, false);

    const forbiddenRes = await fetch(`${url}/api/admin/overview`, { headers: { Cookie: regularCookie } });
    assert.equal(forbiddenRes.status, 403);

    // 4. Owner (felipelima85@gmail.com) gets isAdmin=true and full access
    const ownerUser = appServer.repository.upsertGooglePlayer({
      googleId: 'google-owner-001',
      email: 'felipelima85@gmail.com',
      name: 'Felipe Lima',
    });
    const ownerToken = appServer.repository.createSession(ownerUser.id);
    const ownerCookie = `ddr_session=${ownerToken}`;
    const ownerHeaders = { Cookie: ownerCookie, 'Content-Type': 'application/json' };

    const ownerMe = await (await fetch(`${url}/api/me`, { headers: { Cookie: ownerCookie } })).json();
    assert.equal(ownerMe.authenticated, true);
    assert.equal(ownerMe.isAdmin, true);

    // Overview
    const overviewRes = await fetch(`${url}/api/admin/overview`, { headers: { Cookie: ownerCookie } });
    assert.equal(overviewRes.status, 200);
    const overview = await overviewRes.json();
    assert.equal(overview.ownerEmail, 'felipelima85@gmail.com');
    assert.ok(overview.totalQuestions >= 300);
    assert.equal(overview.totalPlayers, 2);

    // Questions CRUD: Create -> Search -> Update -> Delete
    const createQRes = await fetch(`${url}/api/admin/questions`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        category: 'Ciência',
        difficulty: 3,
        prompt: 'Qual é o símbolo químico do ouro na tabela periódica (teste admin)?',
        options: ['Ag', 'Au', 'Fe', 'Cu'],
        correctIndex: 1,
        explanation: 'Au vem do latim aurum.',
      }),
    });
    assert.equal(createQRes.status, 201);
    const createdQ = await createQRes.json();
    assert.ok(createdQ.id > 0);
    assert.equal(createdQ.correctIndex, 1);

    const listQRes = await fetch(
      `${url}/api/admin/questions?q=${encodeURIComponent('teste admin')}&category=${encodeURIComponent('Ciência')}`,
      { headers: { Cookie: ownerCookie } }
    );
    assert.equal(listQRes.status, 200);
    const listQ = await listQRes.json();
    assert.equal(listQ.total, 1);
    assert.equal(listQ.items[0].id, createdQ.id);

    const updateQRes = await fetch(`${url}/api/admin/questions/${createdQ.id}`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        category: 'Ciência',
        difficulty: 4,
        prompt: 'Qual é o símbolo químico do ouro na tabela periódica (teste admin editado)?',
        options: ['Ag', 'Au', 'Fe', 'Cu'],
        correctIndex: 1,
        explanation: 'Au vem do latim aurum (atualizado).',
      }),
    });
    assert.equal(updateQRes.status, 200);
    const updatedQ = await updateQRes.json();
    assert.equal(updatedQ.difficulty, 4);

    const delQRes = await fetch(`${url}/api/admin/questions/${createdQ.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(delQRes.status, 200);

    // Players management: List -> Patch ELO -> Reset Stats -> Prevent self-delete -> Delete regular user
    const playersList = await (
      await fetch(`${url}/api/admin/players?q=Jogador`, { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(playersList.total, 1);
    assert.equal(playersList.items[0].id, regularUser.id);

    const patchPRes = await fetch(`${url}/api/admin/players/${regularUser.id}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ elo: 1450, wins: 7, losses: 2 }),
    });
    assert.equal(patchPRes.status, 200);
    const patchedP = await patchPRes.json();
    assert.equal(patchedP.elo, 1450);
    assert.equal(patchedP.wins, 7);

    const resetPRes = await fetch(`${url}/api/admin/players/${regularUser.id}/reset-stats`, {
      method: 'POST',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(resetPRes.status, 200);
    const resetP = await resetPRes.json();
    assert.equal(resetP.elo, 1000);
    assert.equal(resetP.wins, 0);

    const selfDelRes = await fetch(`${url}/api/admin/players/${ownerUser.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(selfDelRes.status, 400);

    const delPRes = await fetch(`${url}/api/admin/players/${regularUser.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(delPRes.status, 200);

    // Live rooms: Create a solo room -> List rooms -> Force close room
    const createdRoom = appServer.roomManager.startSolo(ownerUser);
    assert.equal(createdRoom.ok, true);
    const soloRoomId = createdRoom.roomId;

    const roomsRes = await fetch(`${url}/api/admin/rooms`, { headers: { Cookie: ownerCookie } });
    assert.equal(roomsRes.status, 200);
    const roomsData = await roomsRes.json();
    assert.ok(roomsData.rooms.some((r) => r.roomId === soloRoomId));

    const closeRoomRes = await fetch(`${url}/api/admin/rooms/${soloRoomId}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(closeRoomRes.status, 200);
    assert.equal(appServer.roomManager.getRoom(soloRoomId), null);

    // Matches history endpoint
    const matchesRes = await fetch(`${url}/api/admin/matches`, { headers: { Cookie: ownerCookie } });
    assert.equal(matchesRes.status, 200);
    const matchesData = await matchesRes.json();
    assert.ok(Array.isArray(matchesData.items));
  } finally {
    await appServer.stop();
  }
});

// ============================================================================
// 10. Top 5 Highest Scores per Player (DB pruning + REST APIs)
// ============================================================================
test('Top 5 Highest Scores: records and retains strictly the top 5 scores per player across matches', async () => {
  const appServer = createAppServer({ dbPath: ':memory:', port: 0, timers: FAST_TIMERS });
  const { url } = await appServer.start();

  try {
    const p1 = appServer.repository.upsertGooglePlayer({
      googleId: 'top5-player-1',
      email: 'top5@example.com',
      name: 'TopFiveHero',
    });
    const p2 = appServer.repository.upsertGooglePlayer({
      googleId: 'top5-player-2',
      email: 'top5rival@example.com',
      name: 'TopFiveRival',
    });

    const scores = [12000, 50000, 8000, 250000, 15000, 1000000, 75000];
    for (let i = 0; i < scores.length; i += 1) {
      appServer.repository.recordMatch({
        id: `top5-match-${i + 1}`,
        mode: i % 2 === 0 ? 'solo' : 'duel_1v1',
        status: 'finished',
        winnerId: p1.id,
        players: [
          { playerId: p1.id, score: scores[i], finalRank: 1, eloDelta: 0 },
          ...(i === 0 ? [{ playerId: p2.id, score: 300000, finalRank: 2, eloDelta: 0 }] : []),
        ],
      });
    }

    // DB must retain strictly the 5 highest scores for p1: [1000000, 250000, 75000, 50000, 15000]
    const dbTop5 = appServer.repository.getPlayerTopScores(p1.id, 10);
    assert.equal(dbTop5.length, 5);
    assert.deepEqual(
      dbTop5.map((r) => r.score),
      [1000000, 250000, 75000, 50000, 15000]
    );

    // GET /api/players/:username/stats includes topScores
    const statsRes = await fetch(`${url}/api/players/TopFiveHero/stats`);
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.topScores.length, 5);
    assert.equal(stats.topScores[0].score, 1000000);

    // GET /api/me/top-scores returns authenticated player's top 5
    const token = appServer.repository.createSession(p1.id);
    const meTopRes = await fetch(`${url}/api/me/top-scores`, {
      headers: { Cookie: `ddr_session=${token}` },
    });
    assert.equal(meTopRes.status, 200);
    const meTop = await meTopRes.json();
    assert.deepEqual(
      meTop.map((r) => r.score),
      [1000000, 250000, 75000, 50000, 15000]
    );

    // GET /api/leaderboard/top-scores returns global top scores sorted descending
    const globalRes = await fetch(`${url}/api/leaderboard/top-scores?limit=10`);
    assert.equal(globalRes.status, 200);
    const globalTop = await globalRes.json();
    assert.equal(globalTop.length, 6); // 5 from p1 + 1 from p2
    assert.equal(globalTop[0].score, 1000000);
    assert.equal(globalTop[1].score, 300000);
    assert.equal(globalTop[1].username, 'TopFiveRival');
  } finally {
    await appServer.stop();
  }
});

// ============================================================================
// 11. Safe Exit (Saída Segura) in Solo & PvP E2E
// ============================================================================
test('Safe Exit: preserves accumulated score & Top 5 in Solo and finishes cleanly without stall in PvP', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: { ...FAST_TIMERS, roundTimeMs: 4000, roundResultMs: 60 },
  });
  const { wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await c1.connect();
    await c2.connect();

    c1.send({ type: 'auth', username: 'SafeExitSolo' });
    const a1 = await c1.waitFor((m) => m.type === 'auth_ok');
    c2.send({ type: 'auth', username: 'SafeExitRival' });
    const a2 = await c2.waitFor((m) => m.type === 'auth_ok');

    // A) Solo Safe Exit via leave_room after earning points in Round 1 -> saves score & Top 5
    let cursor = c1.messages.length;
    c1.send({ type: 'start_solo' });
    const r1 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 1,
      cursor,
      3000,
      'safe exit solo r1'
    );
    const soloRoomId = r1.state.roomId;
    const soloRoom = appServer.roomManager.getRoom(soloRoomId);

    cursor = c1.messages.length;
    c1.send({ type: 'submit_answer', roomId: soloRoomId, optionIndex: soloRoom.roundState.question.correctIndex });
    const r2 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      3000,
      'safe exit solo r2'
    );
    const earnedScore = r2.state.me.score;
    assert.ok(earnedScore >= 1000);

    cursor = c1.messages.length;
    c1.send({ type: 'leave_room', roomId: soloRoomId });
    await c1.waitForNext((m) => m.type === 'left_room' && m.roomId === soloRoomId, cursor, 2000, 'left solo room');

    // Room must be cleaned up and score must be saved in player_top_scores
    assert.equal(appServer.roomManager.getRoom(soloRoomId), null);
    const topScores = appServer.repository.getPlayerTopScores(a1.player.id, 5);
    assert.equal(topScores.length, 1);
    assert.equal(topScores[0].score, earnedScore);

    // B) PvP 1v1 Safe Exit mid-question -> immediately finishes match awarding win to remaining player
    cursor = c1.messages.length;
    c1.send({ type: 'create_room', mode: 'duel_1v1' });
    const lobby1 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'lobby',
      cursor,
      3000,
      'pvp safe exit lobby'
    );
    const pvpRoomId = lobby1.state.roomId;
    const pvpCode = lobby1.state.code;

    c2.send({ type: 'join_room', code: pvpCode });
    await c2.waitFor((m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.players.length === 2);

    cursor = c2.messages.length;
    c1.send({ type: 'start_match', roomId: pvpRoomId });
    await c2.waitForNext((m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'prep', cursor, 3000, 'pvp prep');

    // Player 1 safely exits during prep -> match finishes cleanly, Player 2 wins without waiting
    cursor = c2.messages.length;
    c1.send({ type: 'leave_room', roomId: pvpRoomId });
    const fin2 = await c2.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'finished',
      cursor,
      3000,
      'pvp finished after rival safe exit'
    );
    assert.equal(fin2.state.finalSummary.winnerId, a2.player.id);
  } finally {
    await c1.close();
    await c2.close();
    await appServer.stop();
  }
});

// ============================================================================
// 12. Category Banning (up to 2 per player, combined in PvP, min 2 active)
// ============================================================================
test('Category Banning: excludes up to 2 banned categories in Solo and combines bans with min 2 active in PvP', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: { ...FAST_TIMERS, roundTimeMs: 4000, roundResultMs: 60 },
  });
  const { wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await c1.connect();
    await c2.connect();

    c1.send({ type: 'auth', username: 'BannerOne' });
    await c1.waitFor((m) => m.type === 'auth_ok');
    c2.send({ type: 'auth', username: 'BannerTwo' });
    await c2.waitFor((m) => m.type === 'auth_ok');

    // A) Solo mode: all categories are mandatory (ignores theme & excludedCategories, full 100% score)
    let cursor = c1.messages.length;
    c1.send({
      type: 'start_solo',
      theme: 'História',
      excludedCategories: ['Games', 'História', 'Ciência'],
    });
    const soloR1 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 1,
      cursor,
      3000,
      'solo mandatory categories r1'
    );
    assert.equal(soloR1.state.theme, null);
    assert.deepEqual(soloR1.state.excludedCategories, []);
    assert.equal(soloR1.state.me.banScoreFactor, 1);
    const soloRoom = appServer.roomManager.getRoom(soloR1.state.roomId);
    assert.equal(soloRoom.questions.length, 12);

    cursor = c1.messages.length;
    c1.send({
      type: 'submit_answer',
      roomId: soloR1.state.roomId,
      optionIndex: soloRoom.roundState.question.correctIndex,
    });
    const soloR2 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === soloR1.state.roomId && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      3000,
      'solo mandatory categories r2'
    );
    assert.ok(soloR2.state.me.score >= 1000, `Expected full Solo score >= 1000, got ${soloR2.state.me.score}`);
    c1.send({ type: 'leave_room', roomId: soloR1.state.roomId });

    // B) PvP Matchmaking 1v1: combines both players' legacy bans via intersection (12 active, 4 excluded) with 100% normal score (no penalty)
    cursor = c1.messages.length;
    c1.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      excludedCategories: ['Games', 'História'],
    });
    c2.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      excludedCategories: ['Ciência', 'Geografia'],
    });

    const matchMsg = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.mode === 'duel_1v1' && m.state.phase === 'prep',
      cursor,
      3000,
      'pvp combined bans prep'
    );
    assert.equal(matchMsg.state.excludedCategories.length, 4);
    assert.equal(matchMsg.state.allowedCategories.length, 12);
    assert.equal(matchMsg.state.categoryMatchStrategy, 'intersection');
    assert.equal(matchMsg.state.me.banScoreFactor, 1);
    const pvpRoom = appServer.roomManager.getRoom(matchMsg.state.roomId);
    assert.ok(
      pvpRoom.questions.every((q) => !['Games', 'História', 'Ciência', 'Geografia'].includes(q.category)),
      'PvP 1v1 must only serve questions from allowed categories'
    );

    // C) Conflict resolution in Elimination: 8 players ban all 16 categories -> at most 14 excluded (min 2 active) and proportional 14/16 penalty retained
    const pA = appServer.repository.getOrCreatePlayer('ElimBanA');
    const pB = appServer.repository.getOrCreatePlayer('ElimBanB');
    const pC = appServer.repository.getOrCreatePlayer('ElimBanC');
    const pD = appServer.repository.getOrCreatePlayer('ElimBanD');
    const pE = appServer.repository.getOrCreatePlayer('ElimBanE');
    const pF = appServer.repository.getOrCreatePlayer('ElimBanF');
    const pG = appServer.repository.getOrCreatePlayer('ElimBanG');
    const pH = appServer.repository.getOrCreatePlayer('ElimBanH');
    const created = appServer.roomManager.createRoom(pA, {
      mode: 'elimination',
      excludedCategories: ['Games', 'História'],
    });
    appServer.roomManager.joinRoomByCode(pB, created.code, {
      excludedCategories: ['Ciência', 'Geografia'],
    });
    appServer.roomManager.joinRoomByCode(pC, created.code, {
      excludedCategories: ['Cultura Pop', 'Conhecimentos Gerais'],
    });
    appServer.roomManager.joinRoomByCode(pD, created.code, {
      excludedCategories: ['Estatuto das GCM (Lei 13.022)', 'Constituição Federal (CF/88)'],
    });
    appServer.roomManager.joinRoomByCode(pE, created.code, {
      excludedCategories: ['Código de Ética (Dec. 1.171)', 'LOM de Salvador'],
    });
    appServer.roomManager.joinRoomByCode(pF, created.code, {
      excludedCategories: ['Estatuto do Desarmamento (Lei 10.826)', 'Lei Maria da Penha (Lei 11.340)'],
    });
    appServer.roomManager.joinRoomByCode(pG, created.code, {
      excludedCategories: ['Lei de Drogas (Lei 11.343)', 'Abuso de Autoridade (Lei 13.869)'],
    });
    appServer.roomManager.joinRoomByCode(pH, created.code, {
      excludedCategories: ['Combate ao Crime Organizado (Lei 15.358)', 'NR-23 (Proteção Contra Incêndios)'],
    });
    assert.equal(created.room.excludedCategories.length, 14);
    assert.ok(Math.abs(created.room._getPlayerBanScoreFactor(pA.id) - 14 / 16) < 0.001);

    // D) Themed mode with legal and new categories: ignores bans, full 100% score
    for (const [idx, themedCat] of [
      'Estatuto das GCM (Lei 13.022)',
      'Combate ao Crime Organizado (Lei 15.358)',
      'NR-23 (Proteção Contra Incêndios)',
    ].entries()) {
      const pT1 = appServer.repository.getOrCreatePlayer(`ThemedLegalA${idx}`);
      const pT2 = appServer.repository.getOrCreatePlayer(`ThemedLegalB${idx}`);
      const themedCreated = appServer.roomManager.createRoom(pT1, {
        mode: 'themed',
        theme: themedCat,
        excludedCategories: ['Games', 'História'],
      });
      appServer.roomManager.joinRoomByCode(pT2, themedCreated.code, {
        excludedCategories: ['Ciência', 'Geografia'],
      });
      const themedStart = themedCreated.room.startMatch(pT1.id);
      assert.equal(themedStart.ok, true, `Themed room (${themedCat}) should start cleanly`);
      assert.deepEqual(themedCreated.room.excludedCategories, []);
      assert.equal(themedCreated.room._getPlayerBanScoreFactor(pT1.id), 1);
      assert.equal(themedCreated.room.questions.length, 5);
      assert.ok(
        themedCreated.room.questions.every((q) => q.category === themedCat),
        `Themed match must only serve ${themedCat} questions`
      );
    }
  } finally {
    await c1.close();
    await c2.close();
    await appServer.stop();
  }
});

// ============================================================================
// 13. Duelo 1v1 Full Category Filter (Host Private, Live Update, Queue Combo)
// ============================================================================
test('Duelo 1v1 Full Category Filter: host filter & live updates in private rooms, intersection/union in matchmaking, 100% score', async () => {
  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: { ...FAST_TIMERS, roundTimeMs: 4000, roundResultMs: 60 },
  });
  const { wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await c1.connect();
    await c2.connect();

    c1.send({ type: 'auth', username: 'FilterHost' });
    await c1.waitFor((m) => m.type === 'auth_ok');
    c2.send({ type: 'auth', username: 'FilterGuest' });
    await c2.waitFor((m) => m.type === 'auth_ok');

    // A) Private room rejects empty category selection
    let cursor = c1.messages.length;
    c1.send({ type: 'create_room', mode: 'duel_1v1', selectedCategories: [] });
    const emptyErr = await c1.waitForNext((m) => m.type === 'error', cursor, 3000, 'empty categories error');
    assert.match(emptyErr.message, /pelo menos 1 categoria/i);

    // B) Private room uses host's selected categories; guest's filter does NOT override host
    cursor = c1.messages.length;
    c1.send({
      type: 'create_room',
      mode: 'duel_1v1',
      selectedCategories: ['História', 'Ciência'],
    });
    const privLobby = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'lobby',
      cursor,
      3000,
      'private room lobby'
    );
    const privRoomId = privLobby.state.roomId;
    const privCode = privLobby.state.code;
    assert.equal(privLobby.state.categoryFilterMode, 'include');
    assert.equal(privLobby.state.categoryMatchStrategy, 'host');
    assert.deepEqual([...privLobby.state.allowedCategories].sort(), ['Ciência', 'História']);

    // Guest joins with completely different selectedCategories -> host filter must remain active
    cursor = c2.messages.length;
    c2.send({
      type: 'join_room',
      code: privCode,
      selectedCategories: ['Games', 'LOM de Salvador'],
    });
    const guestLobby = await c2.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === privRoomId && m.state.players.length === 2,
      cursor,
      3000,
      'guest joined private room'
    );
    assert.deepEqual([...guestLobby.state.allowedCategories].sort(), ['Ciência', 'História']);

    // Non-host attempting update_room_categories is rejected
    cursor = c2.messages.length;
    c2.send({
      type: 'update_room_categories',
      roomId: privRoomId,
      selectedCategories: ['Games'],
    });
    const guestUpdateErr = await c2.waitForNext((m) => m.type === 'error', cursor, 3000, 'non-host update error');
    assert.match(guestUpdateErr.message, /anfitrião/i);

    // Host updates categories live in lobby (single category allowed!)
    cursor = c2.messages.length;
    c1.send({
      type: 'update_room_categories',
      roomId: privRoomId,
      selectedCategories: ['Constituição Federal (CF/88)', 'Estatuto das GCM (Lei 13.022)'],
    });
    const updatedLobby = await c2.waitForNext(
      (m) =>
        m.type === 'room_state' &&
        m.state.roomId === privRoomId &&
        m.state.allowedCategories.includes('Constituição Federal (CF/88)'),
      cursor,
      3000,
      'host live category update'
    );
    assert.deepEqual(
      [...updatedLobby.state.allowedCategories].sort(),
      ['Constituição Federal (CF/88)', 'Estatuto das GCM (Lei 13.022)']
    );

    // Start private match -> serves ONLY host's chosen categories and awards 100% score (banScoreFactor === 1)
    cursor = c1.messages.length;
    c1.send({ type: 'start_match', roomId: privRoomId });
    const privPrep = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === privRoomId && m.state.phase === 'prep',
      cursor,
      3000,
      'private match prep'
    );
    assert.equal(privPrep.state.me.banScoreFactor, 1);
    const privRoom = appServer.roomManager.getRoom(privRoomId);
    assert.equal(privRoom.questions.length, 5);
    assert.ok(
      privRoom.questions.every((q) =>
        ['Constituição Federal (CF/88)', 'Estatuto das GCM (Lei 13.022)'].includes(q.category)
      ),
      'Private 1v1 must only serve questions from host-selected categories'
    );

    c1.send({ type: 'leave_room', roomId: privRoomId });
    c2.send({ type: 'leave_room', roomId: privRoomId });

    // C) Matchmaking queue intersection: [História, Ciência, Games] ∩ [Ciência, Games, Geografia] = [Ciência, Games]
    cursor = c1.messages.length;
    c1.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      selectedCategories: ['História', 'Ciência', 'Games'],
    });
    c2.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      selectedCategories: ['Ciência', 'Games', 'Geografia'],
    });
    const interPrep = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.mode === 'duel_1v1' && m.state.phase === 'prep' && m.state.roomId !== privRoomId,
      cursor,
      3000,
      'queue intersection prep'
    );
    assert.equal(interPrep.state.categoryMatchStrategy, 'intersection');
    assert.deepEqual([...interPrep.state.allowedCategories].sort(), ['Ciência', 'Games']);
    assert.equal(interPrep.state.me.banScoreFactor, 1);
    const interRoom = appServer.roomManager.getRoom(interPrep.state.roomId);
    assert.ok(interRoom.questions.every((q) => ['Ciência', 'Games'].includes(q.category)));

    c1.send({ type: 'leave_room', roomId: interPrep.state.roomId });
    c2.send({ type: 'leave_room', roomId: interPrep.state.roomId });

    // D) Matchmaking queue disjoint fallback (union): [História] ∪ [NR-23] = [História, NR-23]
    cursor = c1.messages.length;
    c1.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      selectedCategories: ['História'],
    });
    c2.send({
      type: 'queue_join',
      mode: 'duel_1v1',
      selectedCategories: ['NR-23 (Proteção Contra Incêndios)'],
    });
    const unionPrep = await c1.waitForNext(
      (m) =>
        m.type === 'room_state' &&
        m.state.mode === 'duel_1v1' &&
        m.state.phase === 'prep' &&
        m.state.roomId !== interPrep.state.roomId,
      cursor,
      3000,
      'queue union fallback prep'
    );
    assert.equal(unionPrep.state.categoryMatchStrategy, 'union');
    assert.deepEqual(
      [...unionPrep.state.allowedCategories].sort(),
      ['História', 'NR-23 (Proteção Contra Incêndios)']
    );
    const unionRoom = appServer.roomManager.getRoom(unionPrep.state.roomId);
    assert.ok(
      unionRoom.questions.every((q) => ['História', 'NR-23 (Proteção Contra Incêndios)'].includes(q.category))
    );
  } finally {
    await c1.close();
    await c2.close();
    await appServer.stop();
  }
});

// ============================================================================
// 14. User Feedback Area & Owner-Only Admin Triage
// ============================================================================
test('User Feedback Area: validates input, enforces rate limit, persists guest/authed feedback, and restricts admin triage to owner', async () => {
  const appServer = createAppServer({ dbPath: ':memory:', port: 0, timers: FAST_TIMERS });
  const { url } = await appServer.start();

  try {
    // Prepare regular player & owner admin cookies
    const userPlayer = appServer.repository.upsertGooglePlayer({
      googleId: 'fb-user-sub',
      email: 'jogador.feedback@example.com',
      name: 'Jogador Feedback',
      avatarUrl: null,
    });
    const userCookie = `ddr_session=${appServer.repository.createSession(userPlayer.id)}`;

    const ownerPlayer = appServer.repository.upsertGooglePlayer({
      googleId: 'fb-owner-sub',
      email: 'felipelima85@gmail.com',
      name: 'Felipe Owner',
      avatarUrl: null,
    });
    const ownerCookie = `ddr_session=${appServer.repository.createSession(ownerPlayer.id)}`;

    // 1. Validation rejections
    const badRating = await fetch(`${url}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 6, category: 'suggestion', message: 'Mensagem longa válida para teste.' }),
    });
    assert.equal(badRating.status, 400);

    const badCat = await fetch(`${url}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 4, category: 'invalid_type', message: 'Mensagem longa válida para teste.' }),
    });
    assert.equal(badCat.status, 400);

    const shortMsg = await fetch(`${url}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 4, category: 'bug', message: 'curta' }),
    });
    assert.equal(shortMsg.status, 400);

    // 2. Guest submission succeeds (playerName === 'Visitante')
    const guestRes = await fetch(`${url}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: 5,
        category: 'praise',
        message: 'Jogo excelente para estudar legislação de concursos!',
        contextMode: 'duel_1v1',
        contextScreen: 'post_match',
      }),
    });
    assert.equal(guestRes.status, 201);
    const guestData = await guestRes.json();
    assert.equal(guestData.ok, true);
    assert.equal(guestData.feedback.status, 'new');

    // 3. Authenticated player submission attaches username & email, and 6th submission triggers HTTP 429
    let authedFeedbackId = null;
    for (let i = 1; i <= 5; i += 1) {
      const res = await fetch(`${url}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({
          rating: i === 1 ? 3 : 4,
          category: i === 1 ? 'bug' : 'suggestion',
          message: `Feedback autenticado número ${i} com texto suficientemente detalhado.`,
          contextMode: 'solo',
          contextScreen: 'topbar',
        }),
      });
      assert.equal(res.status, 201, `Submission #${i} should succeed`);
      const body = await res.json();
      if (i === 1) authedFeedbackId = body.feedback.id;
    }

    const rateLimited = await fetch(`${url}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({
        rating: 5,
        category: 'praise',
        message: 'Sexto envio consecutivo que deve ser bloqueado pelo limite.',
      }),
    });
    assert.equal(rateLimited.status, 429);

    // 4. Non-admin & unauthenticated are blocked from /api/admin/feedback*
    assert.equal((await fetch(`${url}/api/admin/feedback`)).status, 401);
    assert.equal((await fetch(`${url}/api/admin/feedback`, { headers: { Cookie: userCookie } })).status, 403);
    assert.equal(
      (
        await fetch(`${url}/api/admin/feedback/${authedFeedbackId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: userCookie },
          body: JSON.stringify({ status: 'resolved' }),
        })
      ).status,
      403
    );

    // 5. Owner can list, filter, inspect KPIs, update status, and delete
    const listAll = await (
      await fetch(`${url}/api/admin/feedback`, { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(listAll.total, 6);
    assert.equal(listAll.stats.total, 6);
    assert.equal(listAll.stats.newCount, 6);
    assert.ok(listAll.items.some((f) => f.playerName === 'Visitante' && f.contextScreen === 'post_match'));
    assert.ok(
      listAll.items.some(
        (f) => f.playerName === 'Jogador Feedback' && f.playerEmail === 'jogador.feedback@example.com'
      )
    );

    const overview = await (
      await fetch(`${url}/api/admin/overview`, { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(overview.feedbackStats.total, 6);
    assert.equal(overview.feedbackStats.newCount, 6);

    const bugFiltered = await (
      await fetch(`${url}/api/admin/feedback?category=bug`, { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(bugFiltered.total, 1);
    assert.equal(bugFiltered.items[0].id, authedFeedbackId);

    // Update status
    const patchRes = await fetch(`${url}/api/admin/feedback/${authedFeedbackId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.status, 'resolved');

    // Invalid status rejected
    const badPatch = await fetch(`${url}/api/admin/feedback/${authedFeedbackId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ status: 'bogus' }),
    });
    assert.equal(badPatch.status, 400);

    // Delete feedback
    const delRes = await fetch(`${url}/api/admin/feedback/${authedFeedbackId}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(delRes.status, 200);

    const afterDel = await (
      await fetch(`${url}/api/admin/feedback`, { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(afterDel.total, 5);
    assert.equal(afterDel.stats.newCount, 5);
  } finally {
    await appServer.stop();
  }
});

// ============================================================================
// 15. Round Result Overlay: 60s Default & User-Controlled Continue (Solo & PvP)
// ============================================================================
test('Round Result Overlay: defaults to 60s and advances immediately on user Continue (Solo, PvP consensus, bots, disconnect)', async () => {
  // 1. Default timer is exactly 60 seconds (1 minute)
  assert.equal(DEFAULT_TIMERS.roundResultMs, 60000);

  const appServer = createAppServer({
    dbPath: ':memory:',
    port: 0,
    allowTestAuth: true,
    timers: { ...FAST_TIMERS, roundTimeMs: 4000, roundResultMs: 60000 },
  });
  const { wsUrl } = await appServer.start();
  const c1 = new WsTestClient(wsUrl);
  const c2 = new WsTestClient(wsUrl);

  try {
    await c1.connect();
    await c2.connect();

    c1.send({ type: 'auth', username: 'ReaderOne' });
    await c1.waitFor((m) => m.type === 'auth_ok');
    c2.send({ type: 'auth', username: 'ReaderTwo' });
    await c2.waitFor((m) => m.type === 'auth_ok');

    // A) Solo mode: enters round_result with ~60s window and advances immediately on continue_round_result
    let cursor = c1.messages.length;
    c1.send({ type: 'start_solo' });
    const soloR1 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'question' && m.state.currentRound === 1,
      cursor,
      3000,
      'solo r1'
    );
    const soloRoom = appServer.roomManager.getRoom(soloR1.state.roomId);

    cursor = c1.messages.length;
    c1.send({
      type: 'submit_answer',
      roomId: soloRoom.id,
      optionIndex: soloRoom.roundState.question.correctIndex,
    });
    const soloRes = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === soloRoom.id && m.state.phase === 'round_result',
      cursor,
      3000,
      'solo round_result'
    );
    assert.ok(soloRes.state.phaseEndsAt - soloRes.state.phaseStartedAt >= 59000);
    assert.deepEqual(soloRes.state.roundResultAck, {
      readyCount: 0,
      requiredCount: 1,
      meReady: false,
      canContinue: true,
      nextAction: 'next_round',
    });

    // Advance immediately on user decision (no 60s wait!)
    cursor = c1.messages.length;
    c1.send({ type: 'continue_round_result', roomId: soloRoom.id });
    const soloR2 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === soloRoom.id && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      2000,
      'solo r2 after continue'
    );
    assert.equal(soloR2.state.currentRound, 2);
    c1.send({ type: 'leave_room', roomId: soloRoom.id });

    // B) PvP 1v1 (2 humans): requires BOTH humans to click Continue before advancing
    cursor = c1.messages.length;
    c1.send({ type: 'create_room', mode: 'duel_1v1' });
    const pvpLobby = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'lobby',
      cursor,
      3000,
      'pvp continue lobby'
    );
    const pvpRoomId = pvpLobby.state.roomId;

    c2.send({ type: 'join_room', code: pvpLobby.state.code });
    await c2.waitFor((m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.players.length === 2);

    cursor = c1.messages.length;
    c1.send({ type: 'start_match', roomId: pvpRoomId });
    await c1.waitForNext((m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'prep', cursor, 3000, 'pvp prep');
    c1.send({ type: 'select_loadout', roomId: pvpRoomId, abilities: ['escudo', 'cartas', 'nevoa'] });
    c2.send({ type: 'select_loadout', roomId: pvpRoomId, abilities: ['escudo', 'cartas', 'pressao'] });

    const pvpR1 = await c1.waitFor((m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'question' && m.state.currentRound === 1);
    const pvpRoom = appServer.roomManager.getRoom(pvpRoomId);
    const correctIdx = pvpRoom.roundState.question.correctIndex;

    cursor = c1.messages.length;
    c1.send({ type: 'submit_answer', roomId: pvpRoomId, optionIndex: correctIdx });
    c2.send({ type: 'submit_answer', roomId: pvpRoomId, optionIndex: correctIdx });
    const pvpRes = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'round_result',
      cursor,
      3000,
      'pvp r1 round_result'
    );
    assert.equal(pvpRes.state.roundResultAck.requiredCount, 2);
    assert.equal(pvpRes.state.roundResultAck.readyCount, 0);

    // Player 1 clicks Continue -> stays in round_result waiting for Player 2 (1/2)
    cursor = c1.messages.length;
    let c2Cursor = c2.messages.length;
    c1.send({ type: 'continue_round_result', roomId: pvpRoomId });
    const waitStateP1 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.roundResultAck?.readyCount === 1,
      cursor,
      2000,
      'p1 waiting for p2'
    );
    assert.equal(waitStateP1.state.phase, 'round_result');
    assert.equal(waitStateP1.state.roundResultAck.meReady, true);
    const waitStateP2 = await c2.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.roundResultAck?.readyCount === 1,
      c2Cursor,
      2000,
      'p2 sees 1/2 ready'
    );
    assert.equal(waitStateP2.state.roundResultAck.meReady, false);

    // Player 2 clicks Continue -> immediately advances to Round 2
    cursor = c1.messages.length;
    c2.send({ type: 'continue_round_result', roomId: pvpRoomId });
    const pvpR2 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      2000,
      'pvp r2 after both continue'
    );
    assert.equal(pvpR2.state.currentRound, 2);

    // C) Disconnect during round_result does NOT stall remaining human who already confirmed
    const correctIdx2 = pvpRoom.roundState.question.correctIndex;
    cursor = c1.messages.length;
    c1.send({ type: 'submit_answer', roomId: pvpRoomId, optionIndex: correctIdx2 });
    c2.send({ type: 'submit_answer', roomId: pvpRoomId, optionIndex: correctIdx2 });
    await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'round_result' && m.state.currentRound === 2,
      cursor,
      3000,
      'pvp r2 round_result'
    );

    cursor = c1.messages.length;
    c1.send({ type: 'continue_round_result', roomId: pvpRoomId });
    await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.roundResultAck?.readyCount === 1,
      cursor,
      2000,
      'p1 ready r2'
    );

    cursor = c1.messages.length;
    await c2.close();
    const pvpR3 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === pvpRoomId && m.state.phase === 'question' && m.state.currentRound === 3,
      cursor,
      2000,
      'pvp r3 immediately after rival disconnects'
    );
    assert.equal(pvpR3.state.currentRound, 3);
    c1.send({ type: 'leave_room', roomId: pvpRoomId });

    // D) PvP vs Bot: bot does NOT block Continue (requiredCount === 1)
    cursor = c1.messages.length;
    c1.send({ type: 'create_room', mode: 'duel_1v1' });
    const botLobby = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.phase === 'lobby' && m.state.roomId !== pvpRoomId,
      cursor,
      3000,
      'bot duel lobby'
    );
    const botRoomId = botLobby.state.roomId;
    c1.send({ type: 'add_bot', roomId: botRoomId });
    await c1.waitFor((m) => m.type === 'room_state' && m.state.roomId === botRoomId && m.state.players.length === 2);
    c1.send({ type: 'start_match', roomId: botRoomId });
    await c1.waitFor((m) => m.type === 'room_state' && m.state.roomId === botRoomId && m.state.phase === 'prep');
    c1.send({ type: 'select_loadout', roomId: botRoomId, abilities: ['escudo', 'cartas', 'nevoa'] });
    await c1.waitFor((m) => m.type === 'room_state' && m.state.roomId === botRoomId && m.state.phase === 'question' && m.state.currentRound === 1);
    const botRoom = appServer.roomManager.getRoom(botRoomId);

    cursor = c1.messages.length;
    c1.send({ type: 'submit_answer', roomId: botRoomId, optionIndex: botRoom.roundState.question.correctIndex });
    const botRes = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === botRoomId && m.state.phase === 'round_result',
      cursor,
      3000,
      'bot duel round_result'
    );
    assert.equal(botRes.state.roundResultAck.requiredCount, 1);

    cursor = c1.messages.length;
    c1.send({ type: 'continue_round_result', roomId: botRoomId });
    const botR2 = await c1.waitForNext(
      (m) => m.type === 'room_state' && m.state.roomId === botRoomId && m.state.phase === 'question' && m.state.currentRound === 2,
      cursor,
      2000,
      'bot duel r2 immediately after human continues'
    );
    assert.equal(botR2.state.currentRound, 2);
  } finally {
    await c1.close();
    await c2.close();
    await appServer.stop();
  }
});


