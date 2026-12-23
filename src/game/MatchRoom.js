import crypto from 'node:crypto';
import {
  ABILITIES,
  ABILITY_LIST,
  BOT_PROFILES,
  DEFAULT_LOADOUT,
  DEFAULT_TIMERS,
  MAX_BANNED_CATEGORIES,
  MAX_LOADOUT_SIZE,
  MIN_ACTIVE_CATEGORIES,
  MODES,
  SOLO_DEFAULT_LOADOUT,
  SOLO_LADDER,
  getRiskTier,
} from './constants.js';
import { calculateEloDeltas } from './elo.js';

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class MatchRoom {
  constructor({
    id = crypto.randomUUID(),
    code,
    mode = 'duel_1v1',
    theme = null,
    totalRounds = null,
    hostId = null,
    isPrivate = false,
    isMatchmaking = false,
    repository,
    timers = {},
    onStateChange = () => {},
    onEvent = () => {},
  }) {
    const modeConfig = MODES[mode];
    if (!modeConfig) {
      throw new Error(`Modo de jogo inválido: ${mode}`);
    }

    this.id = id;
    this.code = code;
    this.mode = mode;
    this.modeConfig = modeConfig;
    this.theme = mode === 'solo' ? null : theme || null;
    this.totalRounds = Math.max(1, Number(totalRounds) || modeConfig.defaultRounds);
    this.hostId = hostId;
    this.isPrivate = Boolean(isPrivate || modeConfig.isSolo);
    this.isMatchmaking = Boolean(isMatchmaking);
    this.repository = repository;
    this.onStateChange = onStateChange;
    this.onEvent = onEvent;

    const roundTimeMs = timers.roundTimeMs ?? modeConfig.roundTimeMs;
    const prepMs = timers.prepMs ?? DEFAULT_TIMERS.prepMs;
    const abilityWindowMs = Math.min(
      timers.abilityWindowMs ?? DEFAULT_TIMERS.abilityWindowMs,
      roundTimeMs
    );
    const roundResultMs = timers.roundResultMs ?? DEFAULT_TIMERS.roundResultMs;
    const decisiveChoiceMs = timers.decisiveChoiceMs ?? DEFAULT_TIMERS.decisiveChoiceMs;

    this.timers = {
      prepMs,
      roundTimeMs,
      abilityWindowMs,
      roundResultMs,
      decisiveChoiceMs,
      botPrepDelayMs:
        timers.botPrepDelayMs ?? Math.min(DEFAULT_TIMERS.botPrepDelayMs, Math.max(5, Math.floor(prepMs * 0.25))),
      botAbilityDelayMs:
        timers.botAbilityDelayMs ??
        Math.min(DEFAULT_TIMERS.botAbilityDelayMs, Math.max(5, Math.floor(abilityWindowMs * 0.25))),
      botMinThinkMs:
        timers.botMinThinkMs ?? Math.min(DEFAULT_TIMERS.botMinThinkMs, Math.max(10, Math.floor(roundTimeMs * 0.15))),
      botMaxThinkMs:
        timers.botMaxThinkMs ?? Math.min(DEFAULT_TIMERS.botMaxThinkMs, Math.max(20, Math.floor(roundTimeMs * 0.5))),
      botDecisiveDelayMs:
        timers.botDecisiveDelayMs ??
        Math.min(DEFAULT_TIMERS.botDecisiveDelayMs, Math.max(5, Math.floor(decisiveChoiceMs * 0.25))),
    };

    this.phase = 'lobby';
    this.currentRound = 0;
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = null;
    this.createdAt = Date.now();
    this.finishedAt = null;

    this.players = new Map();
    this.playerBans = new Map(); // playerId -> string[] (elimination mode)
    this.playerSelectedCategories = new Map(); // playerId -> string[] (duel_1v1 mode)
    this.allowedCategories = [];
    this.excludedCategories = [];
    this.categoryMatchStrategy = this.mode === 'duel_1v1' ? (this.isMatchmaking ? 'intersection' : 'host') : 'all';
    this.questions = [];
    this.roundState = null;
    this.roundHistory = [];
    this.lastRoundResult = null;
    this.roundResultReadyIds = new Set();
    this.finalSummary = null;

    this.soloStoppedEarly = false;
    this.soloEndedByWrongAnswer = false;
    this.soloCheckpointReached = false;
    this.soloCheckpointScore = 0;
    this.soloReachedMillion = false;
    this.soloRoundsCompleted = 0;

    this._nextBotId = -1;
    this._botProfileIndex = 0;
    this._activeTimers = new Set();
    this._destroyed = false;
  }

  _schedule(fn, delayMs) {
    if (this._destroyed) return null;
    const safeDelay = Math.max(0, delayMs);
    const handle = setTimeout(() => {
      this._activeTimers.delete(handle);
      if (!this._destroyed) {
        fn();
      }
    }, safeDelay);
    this._activeTimers.add(handle);
    return handle;
  }

  _clearAllTimers() {
    for (const handle of this._activeTimers) {
      clearTimeout(handle);
    }
    this._activeTimers.clear();
  }

  destroy() {
    this._destroyed = true;
    this._clearAllTimers();
  }

  _emitState() {
    if (this._destroyed) return;
    this.onStateChange(this);
  }

  _emitEvent(event) {
    if (this._destroyed) return;
    this.onEvent(this, event);
  }

  _getAllCategoryNames() {
    return (this.repository?.getCategories?.() || [])
      .map((c) => (typeof c === 'string' ? c : c.category))
      .filter(Boolean);
  }

  _sanitizePlayerBans(rawBans) {
    if (!Array.isArray(rawBans)) return [];
    const validCategories = new Set(this._getAllCategoryNames());
    const unique = [];
    for (const item of rawBans) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      if (validCategories.size > 0 && !validCategories.has(clean)) continue;
      if (!unique.includes(clean)) {
        unique.push(clean);
      }
      if (unique.length >= MAX_BANNED_CATEGORIES) break;
    }
    return unique;
  }

  _sanitizeSelectedCategories(rawSelected) {
    if (!Array.isArray(rawSelected)) return null;
    const allCategories = this._getAllCategoryNames();
    const validCategories = new Set(allCategories);
    const pickedSet = new Set();
    for (const item of rawSelected) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      if (validCategories.size > 0 && !validCategories.has(clean)) continue;
      pickedSet.add(clean);
    }
    if (allCategories.length > 0) {
      return allCategories.filter((cat) => pickedSet.has(cat));
    }
    return [...pickedSet];
  }

  _resolvePlayerDuelSelection({ selectedCategories = null, excludedCategories = [] } = {}) {
    const allCategories = this._getAllCategoryNames();
    if (Array.isArray(selectedCategories)) {
      const cleanSelected = this._sanitizeSelectedCategories(selectedCategories);
      if (cleanSelected && cleanSelected.length > 0) {
        return cleanSelected;
      }
    }
    if (Array.isArray(excludedCategories) && excludedCategories.length > 0 && allCategories.length > 0) {
      const excludedSet = new Set(
        excludedCategories.map((c) => String(c || '').trim()).filter(Boolean)
      );
      const remaining = allCategories.filter((cat) => !excludedSet.has(cat));
      if (remaining.length > 0) {
        return remaining;
      }
    }
    return [...allCategories];
  }

  _recomputeExcludedCategories() {
    const allCategories = this._getAllCategoryNames();

    if (this.mode === 'solo' || this.theme) {
      this.allowedCategories = this.theme ? [this.theme] : [...allCategories];
      this.excludedCategories = [];
      this.categoryMatchStrategy = this.theme ? 'theme' : 'all';
      return;
    }

    if (this.mode === 'duel_1v1') {
      if (!this.isMatchmaking) {
        const hostSelection =
          this.hostId !== null ? this.playerSelectedCategories.get(this.hostId) : null;
        const active =
          Array.isArray(hostSelection) && hostSelection.length > 0
            ? hostSelection
            : [...allCategories];
        const activeSet = new Set(active);
        this.allowedCategories = allCategories.length > 0
          ? allCategories.filter((cat) => activeSet.has(cat))
          : [...active];
        this.excludedCategories = allCategories.filter((cat) => !activeSet.has(cat));
        this.categoryMatchStrategy = 'host';
        return;
      }

      // Matchmaking queue for duel_1v1: intersection of both players' sets, fallback to union if disjoint
      const humanSelections = [];
      for (const p of this.players.values()) {
        if (p.isBot) continue;
        const sel = this.playerSelectedCategories.get(p.id);
        humanSelections.push(
          Array.isArray(sel) && sel.length > 0 ? new Set(sel) : new Set(allCategories)
        );
      }

      if (humanSelections.length === 0) {
        this.allowedCategories = [...allCategories];
        this.excludedCategories = [];
        this.categoryMatchStrategy = 'all';
        return;
      }

      if (humanSelections.length === 1) {
        const onlySet = humanSelections[0];
        this.allowedCategories = allCategories.filter((cat) => onlySet.has(cat));
        this.excludedCategories = allCategories.filter((cat) => !onlySet.has(cat));
        this.categoryMatchStrategy = 'single';
        return;
      }

      const intersection = allCategories.filter((cat) =>
        humanSelections.every((set) => set.has(cat))
      );
      if (intersection.length > 0) {
        const interSet = new Set(intersection);
        this.allowedCategories = intersection;
        this.excludedCategories = allCategories.filter((cat) => !interSet.has(cat));
        this.categoryMatchStrategy = 'intersection';
      } else {
        const union = allCategories.filter((cat) =>
          humanSelections.some((set) => set.has(cat))
        );
        const finalAllowed = union.length > 0 ? union : [...allCategories];
        const unionSet = new Set(finalAllowed);
        this.allowedCategories = finalAllowed;
        this.excludedCategories = allCategories.filter((cat) => !unionSet.has(cat));
        this.categoryMatchStrategy = 'union';
      }
      return;
    }

    // Elimination mode: keep ban voting with MAX_BANNED_CATEGORIES & MIN_ACTIVE_CATEGORIES
    const maxExcludable = Math.max(0, allCategories.length - MIN_ACTIVE_CATEGORIES);
    if (maxExcludable === 0) {
      this.excludedCategories = [];
      this.allowedCategories = [...allCategories];
      this.categoryMatchStrategy = 'bans';
      return;
    }

    const voteCounts = new Map();
    for (const [pid, bans] of this.playerBans.entries()) {
      if (!this.players.has(pid)) continue;
      for (const cat of bans) {
        voteCounts.set(cat, (voteCounts.get(cat) || 0) + 1);
      }
    }

    const sorted = [...voteCounts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'pt-BR');
    });

    this.excludedCategories = sorted.slice(0, maxExcludable).map(([cat]) => cat);
    const excludedSet = new Set(this.excludedCategories);
    this.allowedCategories = allCategories.filter((cat) => !excludedSet.has(cat));
    this.categoryMatchStrategy = 'bans';
  }

  _getPlayerBanScoreFactor(playerId) {
    if (this.mode === 'solo' || this.mode === 'duel_1v1' || this.theme) return 1;
    const bannedCount = (this.playerBans.get(playerId) || []).length;
    if (bannedCount <= 0) return 1;
    const totalCategories = Math.max(1, this._getAllCategoryNames().length || 16);
    return Math.max(0.1, (totalCategories - bannedCount) / totalCategories);
  }

  updateAllowedCategories(playerId, selectedCategories) {
    if (this.mode !== 'duel_1v1') {
      return { ok: false, error: 'Filtro completo de categorias disponível apenas no Duelo 1v1.' };
    }
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'As categorias só podem ser alteradas na sala de espera.' };
    }
    if (this.isMatchmaking) {
      return { ok: false, error: 'Não é possível alterar categorias em partidas de fila rápida.' };
    }
    if (this.hostId !== null && playerId !== this.hostId) {
      return { ok: false, error: 'Apenas o anfitrião pode alterar as categorias da sala.' };
    }

    const clean = this._sanitizeSelectedCategories(selectedCategories);
    if (!clean || clean.length === 0) {
      return { ok: false, error: 'Selecione pelo menos 1 categoria para o Duelo 1v1.' };
    }

    this.playerSelectedCategories.set(playerId, clean);
    this._recomputeExcludedCategories();
    this._emitState();
    return {
      ok: true,
      allowedCategories: [...this.allowedCategories],
      excludedCategories: [...this.excludedCategories],
    };
  }

  addPlayer(player, { excludedCategories = [], selectedCategories = null } = {}) {
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'A partida já foi iniciada.' };
    }
    if (this.players.has(player.id)) {
      const existing = this.players.get(player.id);
      existing.connected = true;
      if (this.mode === 'duel_1v1') {
        if (
          (Array.isArray(selectedCategories) && selectedCategories.length > 0) ||
          (Array.isArray(excludedCategories) && excludedCategories.length > 0)
        ) {
          this.playerSelectedCategories.set(
            player.id,
            this._resolvePlayerDuelSelection({ selectedCategories, excludedCategories })
          );
          this._recomputeExcludedCategories();
        }
      } else if (Array.isArray(excludedCategories) && excludedCategories.length > 0) {
        this.playerBans.set(player.id, this._sanitizePlayerBans(excludedCategories));
        this._recomputeExcludedCategories();
      }
      return { ok: true, player: existing };
    }
    if (this.players.size >= this.modeConfig.maxPlayers) {
      return { ok: false, error: 'Sala cheia.' };
    }

    const state = {
      id: player.id,
      username: player.username,
      elo: Number.isFinite(player.elo) ? player.elo : 1000,
      isBot: Boolean(player.isBot),
      botSkill: player.botSkill ?? 0.78,
      connected: true,
      score: 0,
      loadout: [],
      loadoutReady: false,
      usedAbilities: new Set(),
      eliminated: false,
      eliminatedRound: null,
      decisiveChoice: null,
      streak: 0,
      correctCount: 0,
      wrongCount: 0,
      finalRank: null,
      eloDelta: 0,
      newElo: Number.isFinite(player.elo) ? player.elo : 1000,
    };

    this.players.set(state.id, state);
    if (this.hostId === null && !state.isBot) {
      this.hostId = state.id;
    }
    if (!state.isBot) {
      if (this.mode === 'duel_1v1') {
        this.playerSelectedCategories.set(
          state.id,
          this._resolvePlayerDuelSelection({ selectedCategories, excludedCategories })
        );
      } else {
        const cleanBans = this._sanitizePlayerBans(excludedCategories);
        if (cleanBans.length > 0) {
          this.playerBans.set(state.id, cleanBans);
        }
      }
      this._recomputeExcludedCategories();
    }

    this._emitState();
    return { ok: true, player: state };
  }

  addBot() {
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'Só é possível adicionar bots no lobby.' };
    }
    if (this.players.size >= this.modeConfig.maxPlayers) {
      return { ok: false, error: 'Sala cheia.' };
    }

    const profile = BOT_PROFILES[this._botProfileIndex % BOT_PROFILES.length];
    this._botProfileIndex += 1;
    const botId = this._nextBotId;
    this._nextBotId -= 1;

    const suffix = this._botProfileIndex > BOT_PROFILES.length ? ` ${Math.abs(botId)}` : '';
    return this.addPlayer({
      id: botId,
      username: `${profile.name}${suffix}`,
      elo: profile.baseElo,
      isBot: true,
      botSkill: profile.skill,
    });
  }

  removePlayer(playerId) {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, error: 'Jogador não está na sala.' };
    }

    if (this.phase === 'lobby') {
      this.players.delete(playerId);
      this.playerBans.delete(playerId);
      this.playerSelectedCategories.delete(playerId);
      if (this.hostId === playerId) {
        const nextHuman = [...this.players.values()].find((p) => !p.isBot);
        this.hostId = nextHuman ? nextHuman.id : null;
      }
      this._recomputeExcludedCategories();
      this._emitState();
      return { ok: true, removed: true };
    }

    if (this.phase === 'finished') {
      player.connected = false;
      return { ok: true, removed: false };
    }

    // Safe exit in Solo mode: preserve accumulated score if player has points
    if (this.mode === 'solo') {
      player.connected = false;
      if (
        player.score > 0 &&
        !this.soloEndedByWrongAnswer &&
        (this.phase === 'question' || this.phase === 'round_result' || this.phase === 'decisive_choice')
      ) {
        this.soloStoppedEarly = true;
        this._finishMatch();
        return { ok: true, removed: true, savedScore: player.score };
      }
      this._clearAllTimers();
      return { ok: true, removed: true, savedScore: 0 };
    }

    // Safe exit in PvP modes: mark player disconnected/eliminated so match never stalls
    player.connected = false;
    if (!player.eliminated) {
      player.eliminated = true;
      player.eliminatedRound = this.currentRound || 1;
    }
    if (this.hostId === playerId) {
      const nextHuman = [...this.players.values()].find((p) => !p.isBot && p.connected);
      this.hostId = nextHuman ? nextHuman.id : null;
    }

    const alivePlayers = [...this.players.values()].filter((p) => !p.eliminated);
    if (
      alivePlayers.length === 0 ||
      ((this.mode === 'duel_1v1' || this.mode === 'elimination') && alivePlayers.length <= 1)
    ) {
      this._finishMatch();
      return { ok: true, removed: false, forfeited: true };
    }

    if (this.phase === 'prep') {
      if (!player.loadoutReady) {
        player.loadout = [...DEFAULT_LOADOUT];
        player.loadoutReady = true;
      }
      if ([...this.players.values()].every((p) => p.loadoutReady || p.eliminated)) {
        this._startNextRound();
        return { ok: true, removed: false, forfeited: true };
      }
    } else if (this.phase === 'question' && this.roundState) {
      this.roundState.activePlayerIds.delete(playerId);
      const allAnswered = [...this.roundState.activePlayerIds].every((id) =>
        this.roundState.answers.has(id)
      );
      if (allAnswered) {
        this._resolveCurrentRound();
        return { ok: true, removed: false, forfeited: true };
      }
    } else if (this.phase === 'round_result') {
      this.roundResultReadyIds.delete(playerId);
      if (this._checkAllRoundResultReady()) {
        return { ok: true, removed: false, forfeited: true };
      }
    } else if (this.phase === 'decisive_choice') {
      player.decisiveChoice = 'guarantee';
      if (alivePlayers.every((p) => p.decisiveChoice !== null)) {
        this._startDecisiveQuestion();
        return { ok: true, removed: false, forfeited: true };
      }
    }

    this._emitState();
    return { ok: true, removed: false, forfeited: true };
  }

  setPlayerConnected(playerId, connected) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.connected = connected;
    if (!connected && this.phase === 'round_result') {
      if (this._checkAllRoundResultReady()) {
        return;
      }
    }
    this._emitState();
  }

  startMatch(requestedByPlayerId = null) {
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'A partida já está em andamento ou finalizada.' };
    }
    if (requestedByPlayerId !== null && this.hostId !== null && requestedByPlayerId !== this.hostId) {
      return { ok: false, error: 'Apenas o anfitrião pode iniciar a partida.' };
    }
    if (this.players.size < this.modeConfig.minPlayers) {
      return {
        ok: false,
        error: `Mínimo de ${this.modeConfig.minPlayers} jogadores necessário para iniciar.`,
      };
    }

    this._recomputeExcludedCategories();
    const questions = this.repository.getQuestionsForMatch({
      category: this.theme || null,
      allowedCategories:
        this.mode === 'duel_1v1' && this.allowedCategories.length > 0 ? this.allowedCategories : null,
      excludedCategories:
        this.theme || this.mode === 'duel_1v1' || this.mode === 'solo' ? [] : this.excludedCategories,
      count: this.totalRounds,
    });

    if (!Array.isArray(questions) || questions.length === 0) {
      return { ok: false, error: 'Não há perguntas disponíveis para iniciar a partida.' };
    }

    this.questions = questions;
    this.totalRounds = Math.min(this.totalRounds, questions.length);

    if (this.mode === 'solo') {
      for (const player of this.players.values()) {
        player.loadout = [...SOLO_DEFAULT_LOADOUT];
        player.loadoutReady = true;
      }
      this._startNextRound();
      return { ok: true };
    }

    this._enterPrepPhase();
    return { ok: true };
  }

  _enterPrepPhase() {
    this._clearAllTimers();
    this.phase = 'prep';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timers.prepMs;

    for (const player of this.players.values()) {
      player.loadout = [];
      player.loadoutReady = false;
    }

    this._emitState();

    for (const player of this.players.values()) {
      if (player.isBot) {
        this._schedule(() => {
          if (this.phase !== 'prep' || player.loadoutReady) return;
          const picked = shuffle(ABILITY_LIST)
            .slice(0, MAX_LOADOUT_SIZE)
            .map((a) => a.id);
          this.selectLoadout(player.id, picked);
        }, this.timers.botPrepDelayMs);
      }
    }

    this._schedule(() => {
      if (this.phase !== 'prep') return;
      for (const player of this.players.values()) {
        if (!player.loadoutReady) {
          player.loadout = [...DEFAULT_LOADOUT];
          player.loadoutReady = true;
        }
      }
      this._startNextRound();
    }, this.timers.prepMs);
  }

  selectLoadout(playerId, abilities) {
    if (this.phase !== 'prep') {
      return { ok: false, error: 'A seleção de ajudas só ocorre na fase de preparação.' };
    }
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, error: 'Jogador não encontrado.' };
    }
    if (!Array.isArray(abilities) || abilities.length !== MAX_LOADOUT_SIZE) {
      return { ok: false, error: `Selecione exatamente ${MAX_LOADOUT_SIZE} ajudas.` };
    }

    const unique = [...new Set(abilities)];
    if (unique.length !== MAX_LOADOUT_SIZE) {
      return { ok: false, error: 'As ajudas selecionadas devem ser distintas.' };
    }
    for (const abilityId of unique) {
      if (!ABILITIES[abilityId]) {
        return { ok: false, error: `Ajuda inválida: ${abilityId}` };
      }
    }

    player.loadout = unique;
    player.loadoutReady = true;
    this._emitState();

    const allReady = [...this.players.values()].every((p) => p.loadoutReady);
    if (allReady) {
      this._clearAllTimers();
      this._startNextRound();
    }

    return { ok: true, loadout: player.loadout };
  }

  _getSurvivingPlayers() {
    return [...this.players.values()].filter((p) => !p.eliminated);
  }

  _getActivePlayersForRound(isDecisive) {
    return [...this.players.values()].filter((p) => {
      if (p.eliminated) return false;
      if (isDecisive && p.decisiveChoice === 'guarantee') return false;
      return true;
    });
  }

  _startNextRound() {
    this._clearAllTimers();
    this.currentRound += 1;

    const question = this.questions[this.currentRound - 1];
    if (!question) {
      this._finishMatch();
      return;
    }

    const tier = getRiskTier(this.currentRound, this.totalRounds, this.mode);
    const isDecisive = tier.isDecisive;
    const activePlayers = this._getActivePlayersForRound(isDecisive);

    if (activePlayers.length === 0) {
      this._finishMatch();
      return;
    }

    const now = Date.now();
    const roundEndsAt = now + this.timers.roundTimeMs;
    const abilityWindowEndsAt = this.mode === 'solo' ? roundEndsAt : now + this.timers.abilityWindowMs;

    const effects = new Map();
    for (const p of activePlayers) {
      effects.set(p.id, {
        fogHiddenIndex: null,
        eliminatedOptions: [],
        pollPercentages: null,
        abilitiesLocked: false,
        shieldActive: false,
        shieldConsumedBySabotage: false,
        pressureApplied: false,
        effectiveDeadlineAt: roundEndsAt,
      });
    }

    this.phase = 'question';
    this.phaseStartedAt = now;
    this.phaseEndsAt = roundEndsAt;
    this.roundState = {
      roundNumber: this.currentRound,
      question,
      tier,
      isDecisive,
      questionStartedAt: now,
      abilityWindowEndsAt,
      roundEndsAt,
      activePlayerIds: new Set(activePlayers.map((p) => p.id)),
      answers: new Map(),
      timedOutPlayerIds: new Set(),
      effects,
      abilityLog: [],
      firstAnsweredPlayerId: null,
      firstCorrectPlayerId: null,
    };

    this._emitState();

    // Schedule bot abilities and answers
    for (const player of activePlayers) {
      if (player.isBot) {
        this._scheduleBotRoundActions(player);
      }
    }

    // Master round timeout
    this._schedule(() => {
      if (this.phase === 'question' && this.roundState?.roundNumber === this.currentRound) {
        this._resolveRound();
      }
    }, this.timers.roundTimeMs);
  }

  _scheduleBotRoundActions(bot) {
    const roundNumber = this.currentRound;

    // Maybe use an ability during the ability window
    const unused = bot.loadout.filter((id) => !bot.usedAbilities.has(id));
    if (unused.length > 0 && Math.random() < 0.45) {
      const abilityId = unused[randomInt(0, unused.length - 1)];
      this._schedule(() => {
        if (this.phase !== 'question' || this.roundState?.roundNumber !== roundNumber) return;
        if (this.roundState.answers.has(bot.id)) return;
        const ability = ABILITIES[abilityId];
        let targetId = null;
        if (ability.requiresTarget) {
          const rivals = [...this.roundState.activePlayerIds].filter((id) => id !== bot.id);
          if (rivals.length === 0) return;
          targetId = rivals[randomInt(0, rivals.length - 1)];
        }
        this.useAbility(bot.id, { abilityId, targetId });
      }, this.timers.botAbilityDelayMs);
    }

    // Schedule answer submission
    const thinkMs = randomInt(this.timers.botMinThinkMs, this.timers.botMaxThinkMs);
    this._schedule(() => {
      if (this.phase !== 'question' || this.roundState?.roundNumber !== roundNumber) return;
      if (this.roundState.answers.has(bot.id) || this.roundState.timedOutPlayerIds.has(bot.id)) return;

      const eff = this.roundState.effects.get(bot.id);
      if (!eff || Date.now() > eff.effectiveDeadlineAt) return;

      const q = this.roundState.question;
      const available = [0, 1, 2, 3].filter(
        (idx) => !eff.eliminatedOptions.includes(idx) && eff.fogHiddenIndex !== idx
      );
      if (available.length === 0) return;

      // Accuracy scales with bot skill and question difficulty (1..5)
      const difficultyPenalty = (q.difficulty - 1) * 0.08;
      const correctChance = Math.max(0.25, Math.min(0.95, bot.botSkill - difficultyPenalty));
      let chosen;
      if (available.includes(q.correctIndex) && Math.random() < correctChance) {
        chosen = q.correctIndex;
      } else {
        const wrongs = available.filter((idx) => idx !== q.correctIndex);
        chosen = wrongs.length > 0 ? wrongs[randomInt(0, wrongs.length - 1)] : available[0];
      }

      this.submitAnswer(bot.id, chosen);
    }, thinkMs);
  }

  useAbility(playerId, { abilityId, targetId = null } = {}) {
    if (this.phase !== 'question' || !this.roundState) {
      return { ok: false, error: 'Ajudas só podem ser usadas durante uma pergunta.' };
    }
    const now = Date.now();
    if (this.mode !== 'solo' && now > this.roundState.abilityWindowEndsAt) {
      return { ok: false, error: 'Janela de ativação de ajudas encerrada nesta rodada.' };
    }
    if (!this.roundState.activePlayerIds.has(playerId)) {
      return { ok: false, error: 'Jogador não está ativo nesta rodada.' };
    }
    if (this.roundState.answers.has(playerId)) {
      return { ok: false, error: 'Você já respondeu esta pergunta.' };
    }

    const player = this.players.get(playerId);
    const ability = ABILITIES[abilityId];
    if (!player || !ability) {
      return { ok: false, error: 'Ajuda inválida.' };
    }
    if (
      this.mode === 'solo' &&
      (abilityId === 'nevoa' || abilityId === 'pressao' || ability.category === 'ofensiva')
    ) {
      return { ok: false, error: 'Ajudas ofensivas não estão disponíveis no modo Solo.' };
    }
    if (!player.loadout.includes(abilityId)) {
      return { ok: false, error: 'Esta ajuda não faz parte do seu loadout.' };
    }
    if (player.usedAbilities.has(abilityId)) {
      return { ok: false, error: 'Esta ajuda já foi utilizada nesta partida.' };
    }

    const actorEffects = this.roundState.effects.get(playerId);
    if (actorEffects.abilitiesLocked) {
      return { ok: false, error: 'Suas ajudas estão bloqueadas por Pressão nesta rodada.' };
    }

    let resolvedTargetId = targetId;
    if (ability.requiresTarget) {
      const rivals = [...this.roundState.activePlayerIds].filter((id) => id !== playerId);
      if (resolvedTargetId === null || resolvedTargetId === undefined) {
        if (rivals.length === 1) {
          resolvedTargetId = rivals[0];
        } else {
          return { ok: false, error: 'Selecione um alvo para esta ajuda ofensiva.' };
        }
      }
      if (resolvedTargetId === playerId || !this.roundState.activePlayerIds.has(resolvedTargetId)) {
        return { ok: false, error: 'Alvo inválido para sabotagem.' };
      }
    }

    player.usedAbilities.add(abilityId);
    let blocked = false;
    const correctIndex = this.roundState.question.correctIndex;

    if (abilityId === 'escudo') {
      actorEffects.shieldActive = true;
    } else if (abilityId === 'cartas') {
      const wrongIndices = [0, 1, 2, 3].filter(
        (idx) => idx !== correctIndex && !actorEffects.eliminatedOptions.includes(idx)
      );
      actorEffects.eliminatedOptions = shuffle(wrongIndices).slice(0, 2);
    } else if (abilityId === 'universitarios') {
      actorEffects.pollPercentages = this._generatePollPercentages(
        correctIndex,
        this.roundState.question.difficulty,
        actorEffects.eliminatedOptions
      );
    } else if (abilityId === 'nevoa') {
      const targetEffects = this.roundState.effects.get(resolvedTargetId);
      if (targetEffects.shieldActive) {
        targetEffects.shieldActive = false;
        targetEffects.shieldConsumedBySabotage = true;
        blocked = true;
      } else {
        const candidates = [0, 1, 2, 3].filter((idx) => !targetEffects.eliminatedOptions.includes(idx));
        const wrongCandidates = candidates.filter((idx) => idx !== correctIndex);
        const pool = wrongCandidates.length > 0 ? wrongCandidates : candidates;
        if (pool.length > 0) {
          targetEffects.fogHiddenIndex = pool[randomInt(0, pool.length - 1)];
        }
        const remaining = Math.max(0, targetEffects.effectiveDeadlineAt - now);
        const halved = remaining >= 1000 ? Math.max(500, Math.floor(remaining / 2)) : Math.floor(remaining / 2);
        targetEffects.effectiveDeadlineAt = now + halved;

        const roundNum = this.roundState.roundNumber;
        this._schedule(() => {
          if (this.phase !== 'question' || this.roundState?.roundNumber !== roundNum) return;
          if (!this.roundState.answers.has(resolvedTargetId)) {
            this.roundState.timedOutPlayerIds.add(resolvedTargetId);
            this._checkAllActiveCompleted();
          }
        }, halved + 5);
      }
    } else if (abilityId === 'pressao') {
      const targetEffects = this.roundState.effects.get(resolvedTargetId);
      if (targetEffects.shieldActive) {
        targetEffects.shieldActive = false;
        targetEffects.shieldConsumedBySabotage = true;
        blocked = true;
      } else {
        targetEffects.abilitiesLocked = true;
        targetEffects.pressureApplied = true;
      }
    }

    const logEntry = {
      actorId: playerId,
      actorName: player.username,
      targetId: resolvedTargetId,
      targetName: resolvedTargetId != null ? this.players.get(resolvedTargetId)?.username ?? null : null,
      abilityId,
      abilityName: ability.name,
      blocked,
      timestamp: now,
    };
    this.roundState.abilityLog.push(logEntry);

    this._emitEvent({ type: 'ability_used', ...logEntry });
    this._emitState();
    return { ok: true, blocked, abilityId, targetId: resolvedTargetId };
  }

  _generatePollPercentages(correctIndex, difficulty, eliminatedOptions = []) {
    const active = [0, 1, 2, 3].filter((idx) => !eliminatedOptions.includes(idx));
    const percentages = [0, 0, 0, 0];
    if (active.length === 0) return percentages;

    // Higher accuracy for easier questions, still biased toward correct on hard questions
    const minBias = Math.max(46, 72 - difficulty * 5);
    const maxBias = Math.min(82, minBias + 14);
    const correctPct = active.includes(correctIndex) ? randomInt(minBias, maxBias) : 0;

    if (active.includes(correctIndex)) {
      percentages[correctIndex] = correctPct;
    }

    const others = active.filter((idx) => idx !== correctIndex);
    let remaining = 100 - correctPct;
    for (let i = 0; i < others.length; i += 1) {
      if (i === others.length - 1) {
        percentages[others[i]] = remaining;
      } else {
        const share = remaining > 0 ? randomInt(0, remaining) : 0;
        percentages[others[i]] = share;
        remaining -= share;
      }
    }
    return percentages;
  }

  submitAnswer(playerId, optionIndex) {
    if (this.phase !== 'question' || !this.roundState) {
      return { ok: false, error: 'Não há pergunta ativa no momento.' };
    }
    if (!this.roundState.activePlayerIds.has(playerId)) {
      return { ok: false, error: 'Você não está participando desta rodada.' };
    }
    if (this.roundState.answers.has(playerId)) {
      return { ok: false, error: 'Resposta já enviada nesta rodada.' };
    }
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
      return { ok: false, error: 'Alternativa inválida.' };
    }

    const now = Date.now();
    const eff = this.roundState.effects.get(playerId);
    if (!eff || now > eff.effectiveDeadlineAt) {
      this.roundState.timedOutPlayerIds.add(playerId);
      this._checkAllActiveCompleted();
      return { ok: false, error: 'Tempo esgotado.' };
    }
    if (eff.eliminatedOptions.includes(optionIndex) || eff.fogHiddenIndex === optionIndex) {
      return { ok: false, error: 'Esta alternativa está bloqueada ou eliminada.' };
    }

    const elapsedMs = Math.max(0, now - this.roundState.questionStartedAt);
    const isCorrect = optionIndex === this.roundState.question.correctIndex;

    this.roundState.answers.set(playerId, {
      optionIndex,
      answeredAt: now,
      elapsedMs,
      isCorrect,
    });

    if (this.roundState.firstAnsweredPlayerId === null) {
      this.roundState.firstAnsweredPlayerId = playerId;
    }
    if (isCorrect && this.roundState.firstCorrectPlayerId === null) {
      this.roundState.firstCorrectPlayerId = playerId;
    }

    this._emitState();
    this._checkAllActiveCompleted();

    return { ok: true, elapsedMs };
  }

  _checkAllActiveCompleted() {
    if (this.phase !== 'question' || !this.roundState) return;
    const allDone = [...this.roundState.activePlayerIds].every(
      (id) => this.roundState.answers.has(id) || this.roundState.timedOutPlayerIds.has(id)
    );
    if (allDone) {
      this._resolveRound();
    }
  }

  _resolveRound() {
    if (this.phase !== 'question' || !this.roundState) return;
    this._clearAllTimers();

    const rs = this.roundState;
    const tier = rs.tier;
    const basePoints = tier.basePoints;
    const multiplier = this.mode === 'solo' ? tier.multiplier : rs.isDecisive ? 2.5 : tier.multiplier;
    const activePlayers = [...rs.activePlayerIds].map((id) => this.players.get(id));

    const results = [];
    const rivalTransfers = new Map();

    for (const player of activePlayers) {
      const ans = rs.answers.get(player.id) || null;
      const eff = rs.effects.get(player.id);
      const banScoreFactor = this._getPlayerBanScoreFactor(player.id);
      let scoreDelta = 0;
      let speedBonus = 0;
      let pressureBonus = 0;
      let shieldSaved = false;

      if (this.mode === 'solo') {
        if (ans && ans.isCorrect) {
          player.streak += 1;
          player.correctCount += 1;

          const baseGain = basePoints;
          const speedRatio =
            this.timers.roundTimeMs > 0 ? Math.max(0, 1 - ans.elapsedMs / this.timers.roundTimeMs) : 0;
          const rawSpeedBonus = Math.round(basePoints * 0.1 * speedRatio);
          speedBonus = Math.round(rawSpeedBonus * banScoreFactor);
          scoreDelta = Math.round((baseGain + rawSpeedBonus) * banScoreFactor);

          this.soloRoundsCompleted += 1;
          if (tier.checkpoint) {
            this.soloCheckpointReached = true;
            this.soloCheckpointScore = Math.max(
              this.soloCheckpointScore,
              Math.round(tier.basePoints * banScoreFactor)
            );
          }
          if (rs.isDecisive) {
            this.soloReachedMillion = true;
          }
        } else {
          player.streak = 0;
          player.wrongCount += 1;

          if (eff.shieldActive) {
            scoreDelta = 0;
            shieldSaved = true;
            this.soloRoundsCompleted += 1;
            if (tier.checkpoint) {
              this.soloCheckpointReached = true;
              this.soloCheckpointScore = Math.max(
                this.soloCheckpointScore,
                Math.round(tier.basePoints * banScoreFactor)
              );
            }
          } else {
            const halfScore = Math.round(player.score * 0.5);
            const keptScore = this.soloCheckpointReached
              ? Math.max(halfScore, this.soloCheckpointScore)
              : halfScore;
            scoreDelta = keptScore - player.score;
            this.soloEndedByWrongAnswer = true;
          }
        }
      } else if (ans && ans.isCorrect) {
        player.streak += 1;
        player.correctCount += 1;

        const baseGain = Math.round(basePoints * multiplier);
        const speedWindow = eff.pressureApplied ? this.timers.roundTimeMs * 0.5 : this.timers.roundTimeMs;
        const speedRatio = speedWindow > 0 ? Math.max(0, 1 - ans.elapsedMs / speedWindow) : 0;
        const rawSpeedBonus = Math.round(basePoints * 0.4 * speedRatio);
        let rawPressureBonus = 0;

        if (rs.firstAnsweredPlayerId !== null && rs.firstAnsweredPlayerId !== player.id) {
          rawPressureBonus = Math.round(basePoints * 0.15);
        }

        speedBonus = Math.round(rawSpeedBonus * banScoreFactor);
        pressureBonus = Math.round(rawPressureBonus * banScoreFactor);
        scoreDelta = Math.round((baseGain + rawSpeedBonus + rawPressureBonus) * banScoreFactor);
      } else {
        player.streak = 0;
        player.wrongCount += 1;

        if (eff.shieldActive) {
          scoreDelta = 0;
          shieldSaved = true;
        } else if (rs.isDecisive) {
          scoreDelta = -Math.round(player.score * 0.5);
        } else {
          const loss = Math.min(player.score, Math.round(basePoints * tier.wrongPenaltyRate));
          scoreDelta = -loss;

          if (this.mode === 'duel_1v1') {
            const rival = activePlayers.find((p) => p.id !== player.id);
            if (rival) {
              const transfer = Math.round(Math.max(loss, basePoints) * 0.2);
              rivalTransfers.set(rival.id, (rivalTransfers.get(rival.id) || 0) + transfer);
            }
          }
        }
      }

      results.push({
        playerId: player.id,
        username: player.username,
        optionIndex: ans ? ans.optionIndex : null,
        elapsedMs: ans ? ans.elapsedMs : null,
        isCorrect: Boolean(ans && ans.isCorrect),
        timedOut: !ans,
        scoreDelta,
        speedBonus,
        pressureBonus,
        transferBonus: 0,
        shieldSaved,
        eliminatedNow: false,
      });
    }

    // Apply 1v1 rival transfer bonuses and update scores
    for (const res of results) {
      const bonus = rivalTransfers.get(res.playerId) || 0;
      if (bonus > 0) {
        res.transferBonus = bonus;
        res.scoreDelta += bonus;
      }
      const player = this.players.get(res.playerId);
      player.score = Math.max(0, player.score + res.scoreDelta);
      res.newScore = player.score;
    }

    // Elimination mode logic
    const eliminatedIds = [];
    if (this.mode === 'elimination' && activePlayers.length > 1) {
      const wrongOrTimeout = results.filter((r) => !r.isCorrect);
      const correctOnes = results.filter((r) => r.isCorrect);

      if (correctOnes.length > 0 && wrongOrTimeout.length > 0) {
        for (const r of wrongOrTimeout) {
          eliminatedIds.push(r.playerId);
        }
      } else if (correctOnes.length === results.length) {
        // Everyone answered right: eliminate the slowest player
        const sortedByTime = [...correctOnes].sort((a, b) => (b.elapsedMs ?? Infinity) - (a.elapsedMs ?? Infinity));
        eliminatedIds.push(sortedByTime[0].playerId);
      } else if (correctOnes.length === 0) {
        // Everyone missed: eliminate slowest/lowest score, keeping at least 1 survivor
        const sorted = [...results].sort((a, b) => {
          const pA = this.players.get(a.playerId);
          const pB = this.players.get(b.playerId);
          if (pA.score !== pB.score) return pA.score - pB.score;
          return (b.elapsedMs ?? Infinity) - (a.elapsedMs ?? Infinity);
        });
        eliminatedIds.push(sorted[0].playerId);
      }

      for (const id of eliminatedIds) {
        const p = this.players.get(id);
        if (p) {
          p.eliminated = true;
          p.eliminatedRound = rs.roundNumber;
        }
        const r = results.find((item) => item.playerId === id);
        if (r) r.eliminatedNow = true;
      }
    }

    const roundSummary = {
      roundNumber: rs.roundNumber,
      questionId: rs.question.id,
      multiplier,
      isDecisive: rs.isDecisive,
      correctIndex: rs.question.correctIndex,
      explanation: rs.question.explanation,
      results,
      eliminatedIds,
    };

    this.roundHistory.push(roundSummary);
    this.lastRoundResult = roundSummary;
    this.roundState = null;

    this.phase = 'round_result';
    this.roundResultReadyIds.clear();
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timers.roundResultMs;

    this._emitState();

    this._schedule(() => {
      this._advanceFromRoundResult();
    }, this.timers.roundResultMs);
  }

  _getRoundResultNextAction() {
    const survivors = this._getSurvivingPlayers();
    const isLastRoundDone = this.currentRound >= this.totalRounds;
    const eliminationFinished = this.mode === 'elimination' && survivors.length <= 1;
    const soloFinished = this.mode === 'solo' && this.soloEndedByWrongAnswer;

    if (isLastRoundDone || eliminationFinished || soloFinished || survivors.length === 0) {
      return 'finish';
    }
    if (this.currentRound === this.totalRounds - 1 && this.totalRounds >= 2) {
      return 'decisive_choice';
    }
    return 'next_round';
  }

  _getRequiredRoundResultHumanIds() {
    const connectedHumans = [...this.players.values()].filter((p) => !p.isBot && p.connected);
    if (connectedHumans.length === 0) return [];
    const nextAction = this._getRoundResultNextAction();
    if (nextAction === 'finish') {
      return connectedHumans.map((p) => p.id);
    }
    const aliveConnectedHumans = connectedHumans.filter((p) => !p.eliminated);
    return (aliveConnectedHumans.length > 0 ? aliveConnectedHumans : connectedHumans).map((p) => p.id);
  }

  _checkAllRoundResultReady() {
    if (this.phase !== 'round_result') return false;
    const requiredIds = this._getRequiredRoundResultHumanIds();
    if (requiredIds.length === 0) return false;
    if (requiredIds.every((id) => this.roundResultReadyIds.has(id))) {
      this._advanceFromRoundResult();
      return true;
    }
    return false;
  }

  _advanceFromRoundResult() {
    if (this.phase !== 'round_result') return;
    this._clearAllTimers();
    this.roundResultReadyIds.clear();
    const nextAction = this._getRoundResultNextAction();
    if (nextAction === 'finish') {
      this._finishMatch();
    } else if (nextAction === 'decisive_choice') {
      this._enterDecisiveChoicePhase();
    } else {
      this._startNextRound();
    }
  }

  acknowledgeRoundResult(playerId) {
    if (this.phase !== 'round_result') {
      return { ok: true, ignored: true };
    }
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, error: 'Jogador não está na sala.' };
    }
    this.roundResultReadyIds.add(playerId);
    if (this._checkAllRoundResultReady()) {
      return { ok: true, advanced: true };
    }
    this._emitState();
    return { ok: true, advanced: false };
  }

  _enterDecisiveChoicePhase() {
    this._clearAllTimers();
    this.phase = 'decisive_choice';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + this.timers.decisiveChoiceMs;

    const survivors = this._getSurvivingPlayers();
    for (const p of survivors) {
      p.decisiveChoice = null;
    }

    this._emitState();

    const maxScore = Math.max(...survivors.map((p) => p.score), 0);
    for (const p of survivors) {
      if (p.isBot) {
        this._schedule(() => {
          if (this.phase !== 'decisive_choice' || p.decisiveChoice !== null) return;
          // Trailing bots risk; leading bots sometimes guarantee if far ahead
          const choice = p.score < maxScore || Math.random() < 0.7 ? 'risk' : 'guarantee';
          this.submitDecisiveChoice(p.id, choice);
        }, this.timers.botDecisiveDelayMs);
      }
    }

    this._schedule(() => {
      if (this.phase !== 'decisive_choice') return;
      for (const p of this._getSurvivingPlayers()) {
        if (p.decisiveChoice === null) {
          p.decisiveChoice = 'guarantee';
        }
      }
      this._proceedAfterDecisiveChoice();
    }, this.timers.decisiveChoiceMs);
  }

  submitDecisiveChoice(playerId, choice) {
    if (this.phase !== 'decisive_choice') {
      return { ok: false, error: 'Não estamos na fase de decisão final.' };
    }
    if (choice !== 'risk' && choice !== 'guarantee') {
      return { ok: false, error: 'Escolha inválida. Use "risk" ou "guarantee".' };
    }
    const player = this.players.get(playerId);
    if (!player || player.eliminated) {
      return { ok: false, error: 'Apenas jogadores sobreviventes podem decidir.' };
    }

    player.decisiveChoice = choice;
    this._emitState();

    const allDecided = this._getSurvivingPlayers().every((p) => p.decisiveChoice !== null);
    if (allDecided) {
      this._clearAllTimers();
      this._proceedAfterDecisiveChoice();
    }

    return { ok: true, choice };
  }

  _proceedAfterDecisiveChoice() {
    const riskPlayers = this._getSurvivingPlayers().filter((p) => p.decisiveChoice === 'risk');
    if (riskPlayers.length === 0) {
      this._finishMatch();
    } else {
      this._startNextRound();
    }
  }

  stopSolo(playerId) {
    if (this.mode !== 'solo') {
      return { ok: false, error: 'Parar antecipadamente só está disponível no modo Solo.' };
    }
    if (this.phase !== 'question' && this.phase !== 'round_result') {
      return { ok: false, error: 'Só é possível parar durante uma pergunta ou resultado de rodada.' };
    }
    if (this.soloEndedByWrongAnswer) {
      return { ok: false, error: 'A partida já está sendo encerrada após erro.' };
    }
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, error: 'Jogador não encontrado.' };
    }
    if (player.score <= 0) {
      return { ok: false, error: 'Você precisa ter pontos acumulados para parar e garantir o prêmio.' };
    }

    this.soloStoppedEarly = true;
    this._finishMatch();
    return { ok: true, finalScore: player.score, stoppedEarly: true };
  }

  _finishMatch() {
    if (this.phase === 'finished') return;
    this._clearAllTimers();

    this.phase = 'finished';
    this.finishedAt = Date.now();
    this.phaseStartedAt = this.finishedAt;
    this.phaseEndsAt = null;
    this.roundState = null;

    const sorted = [...this.players.values()].sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && b.eliminated && a.eliminatedRound !== b.eliminatedRound) {
        return (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0);
      }
      if (a.score !== b.score) return b.score - a.score;
      if (a.correctCount !== b.correctCount) return b.correctCount - a.correctCount;
      return a.id - b.id;
    });

    // Assign ranks (shared rank on exact tie of survival, eliminatedRound, and score)
    for (let i = 0; i < sorted.length; i += 1) {
      if (i > 0) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const isTie =
          prev.eliminated === curr.eliminated &&
          prev.eliminatedRound === curr.eliminatedRound &&
          prev.score === curr.score;
        curr.finalRank = isTie ? prev.finalRank : i + 1;
      } else {
        sorted[i].finalRank = 1;
      }
    }

    if (this.mode === 'solo') {
      for (const p of sorted) {
        p.eloDelta = 0;
        p.newElo = p.elo;
      }
    } else {
      const eloResults = calculateEloDeltas(
        sorted.map((p) => ({ id: p.id, elo: p.elo, rank: p.finalRank }))
      );
      const eloMap = new Map(eloResults.map((r) => [r.id, r]));

      for (const p of sorted) {
        const res = eloMap.get(p.id);
        p.eloDelta = res ? res.eloDelta : 0;
        p.newElo = res ? res.newElo : p.elo;
      }
    }

    const winnerId =
      this.mode === 'solo'
        ? sorted.length > 0 && sorted[0].score > 0
          ? sorted[0].id
          : null
        : sorted.length > 0
          ? sorted[0].id
          : null;

    const recordPayload = {
      id: this.id,
      mode: this.mode,
      theme: this.theme,
      winnerId,
      players: sorted.map((p) => ({
        id: p.id,
        playerId: p.id,
        score: p.score,
        eliminatedRound: p.eliminatedRound,
        finalRank: p.finalRank,
        eloDelta: p.eloDelta,
      })),
      rounds: this.roundHistory.map((r) => ({
        roundNumber: r.roundNumber,
        questionId: r.questionId,
        multiplier: r.multiplier,
        isDecisive: r.isDecisive ? 1 : 0,
      })),
    };

    try {
      if (this.repository && typeof this.repository.recordMatch === 'function') {
        this.repository.recordMatch(recordPayload);
      }
    } catch (err) {
      // Do not crash match state broadcast on persistence error
      this._emitEvent({ type: 'persistence_error', message: err.message });
    }

    const soloPlayer = this.mode === 'solo' ? sorted[0] || null : null;
    this.finalSummary = {
      winnerId,
      standings: sorted.map((p) => ({
        id: p.id,
        username: p.username,
        isBot: p.isBot,
        score: p.score,
        finalRank: p.finalRank,
        eliminated: p.eliminated,
        eliminatedRound: p.eliminatedRound,
        eloBefore: p.elo,
        eloDelta: p.eloDelta,
        newElo: p.newElo,
        correctCount: p.correctCount,
        wrongCount: p.wrongCount,
      })),
      ...(this.mode === 'solo'
        ? {
            soloSummary: {
              stoppedEarly: this.soloStoppedEarly,
              reachedMillion: this.soloReachedMillion,
              checkpointReached: this.soloCheckpointReached,
              checkpointScore: this.soloCheckpointScore,
              finalScore: soloPlayer ? soloPlayer.score : 0,
              roundsCompleted: this.soloRoundsCompleted,
            },
          }
        : {}),
    };

    this._emitEvent({ type: 'match_finished', summary: this.finalSummary });
    this._emitState();
  }

  /**
   * Returns a sanitized state snapshot for a specific player.
   * ANTI-CHEAT: Never includes `correctIndex` or `explanation` while `phase === 'question'`.
   */
  getStateForPlayer(playerId) {
    const now = Date.now();
    const rs = this.roundState;
    const isQuestionPhase = this.phase === 'question' && rs !== null;

    const playersList = [...this.players.values()].map((p) => {
      const isSelf = p.id === playerId;
      return {
        id: p.id,
        username: p.username,
        elo: p.elo,
        isBot: p.isBot,
        connected: p.connected,
        score: p.score,
        loadoutReady: p.loadoutReady,
        loadout: isSelf ? [...p.loadout] : undefined,
        usedAbilities: isSelf ? [...p.usedAbilities] : undefined,
        abilitiesRemainingCount: Math.max(0, p.loadout.length - p.usedAbilities.size),
        eliminated: p.eliminated,
        eliminatedRound: p.eliminatedRound,
        decisiveChoice:
          this.phase === 'decisive_choice' && !isSelf ? (p.decisiveChoice !== null ? 'locked' : null) : p.decisiveChoice,
        streak: p.streak,
        hasAnswered: isQuestionPhase ? rs.answers.has(p.id) : false,
        finalRank: p.finalRank,
        eloDelta: p.eloDelta,
        newElo: p.newElo,
      };
    });

    const self = this.players.get(playerId) || null;
    let roundEffects = null;
    let sanitizedQuestion = null;

    if (isQuestionPhase) {
      const eff = rs.effects.get(playerId);
      if (eff) {
        roundEffects = {
          fogHiddenIndex: eff.fogHiddenIndex,
          eliminatedOptions: [...eff.eliminatedOptions],
          pollPercentages: eff.pollPercentages ? [...eff.pollPercentages] : null,
          abilitiesLocked: eff.abilitiesLocked,
          shieldActive: eff.shieldActive,
          pressureApplied: eff.pressureApplied,
          effectiveDeadlineAt: eff.effectiveDeadlineAt,
        };
      }

      // CRITICAL ANTI-CHEAT: strictly whitelist fields; NEVER expose correctIndex or explanation
      sanitizedQuestion = {
        id: rs.question.id,
        category: rs.question.category,
        difficulty: rs.question.difficulty,
        prompt: rs.question.prompt,
        options: [...rs.question.options],
        tier: rs.tier,
        isDecisive: rs.isDecisive,
        questionStartedAt: rs.questionStartedAt,
        abilityWindowEndsAt: rs.abilityWindowEndsAt,
        roundEndsAt: rs.roundEndsAt,
      };
    }

    const me = self
      ? {
          id: self.id,
          username: self.username,
          score: self.score,
          loadout: [...self.loadout],
          usedAbilities: [...self.usedAbilities],
          availableAbilities: self.loadout.filter((id) => !self.usedAbilities.has(id)),
          loadoutReady: self.loadoutReady,
          eliminated: self.eliminated,
          decisiveChoice: self.decisiveChoice,
          hasAnswered: isQuestionPhase ? rs.answers.has(self.id) : false,
          isActiveThisRound: isQuestionPhase ? rs.activePlayerIds.has(self.id) : !self.eliminated,
          bannedCategories:
            this.mode === 'elimination' ? [...(this.playerBans.get(self.id) || [])] : [],
          selectedCategories:
            this.mode === 'duel_1v1'
              ? [...(this.playerSelectedCategories.get(self.id) || this.allowedCategories)]
              : undefined,
          banScoreFactor: this._getPlayerBanScoreFactor(self.id),
          roundEffects,
        }
      : null;

    return {
      roomId: this.id,
      code: this.code,
      mode: this.mode,
      modeInfo: this.modeConfig,
      theme: this.theme,
      allowedCategories: [...this.allowedCategories],
      excludedCategories: [...this.excludedCategories],
      categoryFilterMode:
        this.mode === 'duel_1v1'
          ? 'include'
          : this.mode === 'elimination'
            ? 'ban'
            : this.theme
              ? 'theme'
              : 'all',
      categoryMatchStrategy: this.categoryMatchStrategy,
      isMatchmaking: Boolean(this.isMatchmaking),
      hostId: this.hostId,
      phase: this.phase,
      currentRound: this.currentRound,
      totalRounds: this.totalRounds,
      serverNow: now,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      players: playersList,
      me,
      question: sanitizedQuestion,
      roundEffects,
      abilityLog: isQuestionPhase ? [...rs.abilityLog] : [],
      lastRoundResult:
        this.phase === 'round_result' || this.phase === 'finished' ? this.lastRoundResult : null,
      roundResultAck:
        this.phase === 'round_result'
          ? (() => {
              const requiredIds = this._getRequiredRoundResultHumanIds();
              const readyCount = requiredIds.filter((id) => this.roundResultReadyIds.has(id)).length;
              return {
                readyCount,
                requiredCount: requiredIds.length,
                meReady: this.roundResultReadyIds.has(playerId),
                canContinue: requiredIds.includes(playerId),
                nextAction: this._getRoundResultNextAction(),
              };
            })()
          : null,
      finalSummary: this.phase === 'finished' ? this.finalSummary : null,
      ...(this.mode === 'solo'
        ? {
            soloLadder: SOLO_LADDER,
            soloCheckpointReached: this.soloCheckpointReached,
            soloCheckpointScore: this.soloCheckpointScore,
          }
        : {}),
    };
  }
}
