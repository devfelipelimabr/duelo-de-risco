import { sound } from './sound.js';

const STORAGE_USERNAME_KEY = 'sdm_pvp_username';
const LETTERS = ['A', 'B', 'C', 'D'];

const DEFAULT_ABILITIES = {
  nevoa: {
    id: 'nevoa',
    name: 'Bloqueio / Névoa',
    shortLabel: 'Névoa',
    category: 'ofensiva',
    requiresTarget: true,
    icon: '🌫️',
    description: 'Oculta 1 alternativa na tela do rival e reduz pela metade o tempo restante dele nesta rodada.',
  },
  pressao: {
    id: 'pressao',
    name: 'Roubo de Turno / Pressão',
    shortLabel: 'Pressão',
    category: 'ofensiva',
    requiresTarget: true,
    icon: '🔒',
    description: 'Bloqueia as ajudas do rival nesta rodada e encurta a janela de bônus de velocidade dele.',
  },
  escudo: {
    id: 'escudo',
    name: 'Escudo',
    shortLabel: 'Escudo',
    category: 'defensiva',
    requiresTarget: false,
    icon: '🛡️',
    description: 'Anula uma sabotagem recebida (Névoa/Pressão) nesta rodada OU protege contra perda de pontos se errar.',
  },
  cartas: {
    id: 'cartas',
    name: 'Cartas',
    shortLabel: 'Cartas',
    category: 'classica',
    requiresTarget: false,
    icon: '🃏',
    description: 'Elimina 2 alternativas incorretas para você nesta rodada.',
  },
  universitarios: {
    id: 'universitarios',
    name: 'Universitários',
    shortLabel: 'Universitários',
    category: 'classica',
    requiresTarget: false,
    icon: '🎓',
    description: 'Exibe porcentagens simuladas de votação dos universitários com viés para a resposta correta.',
  },
};

const ABILITY_META_ICONS = {
  nevoa: '🌫️',
  pressao: '🔒',
  escudo: '🛡️',
  cartas: '🃏',
  universitarios: '🎓',
};

const MODE_LABELS = {
  duel_1v1: 'Duelo 1v1 Rápido',
  elimination: 'Eliminação (4-8)',
  themed: 'Temático / Sazonal',
  solo: 'Solo — Escada do Milhão',
};

const DEFAULT_SOLO_LADDER = [
  { round: 1, basePoints: 1000, label: 'R$ 1.000' },
  { round: 2, basePoints: 2000, label: 'R$ 2.000' },
  { round: 3, basePoints: 5000, label: 'R$ 5.000' },
  { round: 4, basePoints: 10000, label: 'R$ 10.000', checkpoint: true },
  { round: 5, basePoints: 20000, label: 'R$ 20.000' },
  { round: 6, basePoints: 35000, label: 'R$ 35.000' },
  { round: 7, basePoints: 50000, label: 'R$ 50.000' },
  { round: 8, basePoints: 100000, label: 'R$ 100.000', checkpoint: true },
  { round: 9, basePoints: 200000, label: 'R$ 200.000' },
  { round: 10, basePoints: 350000, label: 'R$ 350.000' },
  { round: 11, basePoints: 500000, label: 'R$ 500.000' },
  { round: 12, basePoints: 1000000, label: 'R$ 1.000.000', isDecisive: true },
];

const MAX_BANNED_CATEGORIES = 2;
const BANNED_CATEGORIES_STORAGE_KEY = 'ddr_banned_categories';
const DUEL_CATEGORIES_STORAGE_KEY = 'ddr_duel_selected_categories';

const GENERAL_CATEGORIES_SET = new Set([
  'Conhecimentos Gerais',
  'História',
  'Ciência',
  'Cultura Pop',
  'Games',
  'Geografia',
]);

function loadBannedCategories() {
  try {
    const raw = window.localStorage.getItem(BANNED_CATEGORIES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map((c) => String(c || '').trim()).filter(Boolean))].slice(
      0,
      MAX_BANNED_CATEGORIES
    );
  } catch {
    return [];
  }
}

function saveBannedCategories(list) {
  try {
    window.localStorage.setItem(BANNED_CATEGORIES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function loadDuelSelectedCategories() {
  try {
    const raw = window.localStorage.getItem(DUEL_CATEGORIES_STORAGE_KEY);
    if (!raw) return null; // null => all categories selected
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const clean = [...new Set(parsed.map((c) => String(c || '').trim()).filter(Boolean))];
    return clean.length > 0 ? clean : null;
  } catch {
    return null;
  }
}

function saveDuelSelectedCategories(list) {
  try {
    if (!Array.isArray(list)) {
      window.localStorage.removeItem(DUEL_CATEGORIES_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(DUEL_CATEGORIES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

const state = {
  ws: null,
  wsConnected: false,
  reconnectTimer: null,
  player: null,
  isAdmin: false,
  selectedMode: 'duel_1v1',
  selectedTheme: '',
  bannedCategories: loadBannedCategories(),
  duelSelectedCategories: loadDuelSelectedCategories(),
  leaderboardTab: 'pvp',
  inQueue: false,
  categories: [],
  abilitiesCatalog: { ...DEFAULT_ABILITIES },
  modesCatalog: {},
  roomState: null,
  lastQuestion: null,
  mySelectedOptionIndex: null,
  selectedLoadout: [],
  targetOpponentId: null,
  lastPhase: null,
  lastRoundNumber: null,
  lastTickSecond: null,
  timerInterval: null,
};

// DOM Elements
const $ = (id) => document.getElementById(id);

const els = {
  wsStatus: $('ws-status'),
  wsStatusText: $('ws-status-text'),
  topbarPlayer: $('topbar-player'),
  topbarAvatar: $('topbar-avatar'),
  topbarUsername: $('topbar-username'),
  topbarElo: $('topbar-elo'),
  btnAdmin: $('btn-admin-panel'),
  btnLogout: $('btn-logout'),
  btnMusic: $('btn-music'),
  btnMute: $('btn-mute'),
  btnArenaMute: $('btn-arena-mute'),
  btnArenaLeave: $('btn-arena-leave'),
  btnPrepLeave: $('btn-prep-leave'),
  modalSafeExit: $('modal-safe-exit'),
  safeExitTitle: $('safe-exit-title'),
  safeExitDesc: $('safe-exit-desc'),
  btnSafeExitConfirm: $('btn-safe-exit-confirm'),
  btnSafeExitCancel: $('btn-safe-exit-cancel'),
  mobileModeSummary: $('mobile-mode-summary'),
  decisiveDesc: $('decisive-desc'),
  decisiveRiskTitle: $('decisive-risk-title'),
  decisiveRiskSub: $('decisive-risk-sub'),
  toastContainer: $('toast-container'),

  screens: {
    lobby: $('screen-lobby'),
    roomLobby: $('screen-room-lobby'),
    prep: $('screen-prep'),
    arena: $('screen-arena'),
    postMatch: $('screen-post-match'),
  },

  // Lobby
  profileCard: $('profile-card'),
  mobileLobbyNav: $('mobile-lobby-nav'),
  googleAuthBox: $('google-auth-box'),
  btnGoogleLogin: $('btn-google-login'),
  oauthWarning: $('oauth-warning'),
  loggedInBanner: $('logged-in-banner'),
  profileAvatar: $('profile-avatar'),
  profileDisplayName: $('profile-display-name'),
  profileDisplayEmail: $('profile-display-email'),
  profileStatsBadges: $('profile-stats-badges'),
  statElo: $('stat-elo'),
  statWins: $('stat-wins'),
  statLosses: $('stat-losses'),
  modeCards: $('mode-cards'),
  themePicker: $('theme-picker'),
  themePickerLabel: $('theme-picker-label'),
  selectTheme: $('select-theme'),
  duelCategoriesPicker: $('duel-categories-picker'),
  duelCategoriesCount: $('duel-categories-count'),
  duelCategoryPresets: $('duel-category-presets'),
  duelCategoriesChips: $('duel-categories-chips'),
  btnDuelFilterHelp: $('btn-duel-filter-help'),
  banCategoriesPicker: $('ban-categories-picker'),
  banCategoriesCount: $('ban-categories-count'),
  banCategoriesChips: $('ban-categories-chips'),
  banPenaltyHint: $('ban-penalty-hint'),
  btnClearBans: $('btn-clear-bans'),
  btnQueue: $('btn-queue'),
  btnCreateRoom: $('btn-create-room'),
  btnStartSolo: $('btn-start-solo'),
  queueBanner: $('queue-banner'),
  queueBannerTitle: $('queue-banner-title'),
  queueBannerSub: $('queue-banner-sub'),
  btnLeaveQueue: $('btn-leave-queue'),
  joinCodeForm: $('join-code-form'),
  inputRoomCode: $('input-room-code'),
  btnRefreshRooms: $('btn-refresh-rooms'),
  publicRoomsList: $('public-rooms-list'),
  btnRefreshLeaderboard: $('btn-refresh-leaderboard'),
  leaderboardTabs: $('leaderboard-tabs'),
  leaderboardHead: $('leaderboard-head'),
  leaderboardBody: $('leaderboard-body'),
  myTopScoresBox: $('my-top-scores-box'),
  myTopScoresList: $('my-top-scores-list'),

  // Room Lobby
  roomModeTitle: $('room-mode-title'),
  roomThemeSubtitle: $('room-theme-subtitle'),
  roomCodeValue: $('room-code-value'),
  btnCopyCode: $('btn-copy-code'),
  roomCategoriesSection: $('room-categories-section'),
  roomCategoriesCount: $('room-categories-count'),
  roomCategoriesRoleHint: $('room-categories-role-hint'),
  roomCategoryPresets: $('room-category-presets'),
  roomCategoriesChips: $('room-categories-chips'),
  roomCategoriesReadonly: $('room-categories-readonly'),
  roomPlayerCount: $('room-player-count'),
  roomPlayerMax: $('room-player-max'),
  roomMinHint: $('room-min-hint'),
  roomPlayersGrid: $('room-players-grid'),
  btnLeaveRoom: $('btn-leave-room'),
  btnAddBot: $('btn-add-bot'),
  btnStartMatch: $('btn-start-match'),

  // Prep
  prepTimer: $('prep-timer'),
  prepAbilitiesGrid: $('prep-abilities-grid'),
  prepSelectedCount: $('prep-selected-count'),
  prepReadyList: $('prep-ready-list'),
  btnConfirmLoadout: $('btn-confirm-loadout'),

  // Arena
  arenaContainer: $('arena-container'),
  hudRound: $('hud-round'),
  hudDifficulty: $('hud-difficulty'),
  hudMultiplier: $('hud-multiplier'),
  hudPot: $('hud-pot'),
  hudMyScore: $('hud-my-score'),
  hudTimerText: $('hud-timer-text'),
  timerBarWrap: $('timer-bar-wrap'),
  timerBarFill: $('timer-bar-fill'),
  statusBanners: $('status-banners'),
  opponentsStrip: $('opponents-strip'),
  questionCategory: $('question-category'),
  questionDecisiveBadge: $('question-decisive-badge'),
  questionPrompt: $('question-prompt'),
  optionsGrid: $('options-grid'),
  abilityWindowBadge: $('ability-window-badge'),
  abilityTargetInfo: $('ability-target-info'),
  btnStopSolo: $('btn-stop-solo'),
  arenaAbilities: $('arena-abilities'),

  // Round Result Overlay
  overlayRoundResult: $('overlay-round-result'),
  btnRoundResultClose: $('btn-round-result-close'),
  btnRoundResultContinue: $('btn-round-result-continue'),
  resultBadge: $('result-badge'),
  resultCorrectAnswer: $('result-correct-answer'),
  resultExplanation: $('result-explanation'),
  resultPlayersList: $('result-players-list'),
  btnStopSoloOverlay: $('btn-stop-solo-overlay'),
  resultCountdown: $('result-countdown'),

  // Decisive Modal
  modalDecisive: $('modal-decisive'),
  decisiveTimer: $('decisive-timer'),
  btnDecisiveRisk: $('btn-decisive-risk'),
  btnDecisiveGuarantee: $('btn-decisive-guarantee'),
  decisiveStatusList: $('decisive-status-list'),

  // Post Match
  postMatchHeadline: $('post-match-headline'),
  postMatchSub: $('post-match-sub'),
  postMatchPodium: $('post-match-podium'),
  btnPlaySoloAgain: $('btn-play-solo-again'),
  btnBackLobby: $('btn-back-lobby'),
};

// ==================== UTILITIES ====================

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMoney(value) {
  const num = Number(value) || 0;
  return `R$ ${Math.round(num).toLocaleString('pt-BR')}`;
}

function formatStars(difficulty) {
  const d = Math.max(1, Math.min(5, Number(difficulty) || 1));
  return '★'.repeat(d) + '☆'.repeat(5 - d);
}

function showToast(message, variant = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${variant}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3600);
}

function showScreen(screenKey) {
  Object.entries(els.screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === screenKey);
  });
  document.body.classList.toggle('in-match', screenKey === 'arena' || screenKey === 'prep');
  if (screenKey === 'lobby' || screenKey === 'roomLobby' || screenKey === 'prep') {
    sound.playMusic('lobby');
  } else if (screenKey === 'postMatch') {
    sound.playMusic('victory');
  }
}

function syncMusicForRoom(room) {
  if (!room) {
    sound.playMusic('lobby');
    return;
  }
  if (room.phase === 'finished') {
    sound.playMusic('victory');
  } else if (room.phase === 'decisive_choice' || (room.phase === 'question' && room.isDecisive)) {
    sound.playMusic('decisive');
  } else if (room.phase === 'question' || room.phase === 'round_result') {
    sound.playMusic('tension');
  } else {
    sound.playMusic('lobby');
  }
}

function updateMuteButton() {
  const muted = sound.isMuted();
  els.btnMute.textContent = muted ? '🔇' : '🔊';
  els.btnMute.title = muted ? 'Som desativado (clique para ativar)' : 'Som ativado (clique para silenciar)';
  els.btnMute.classList.toggle('is-off', muted);
  if (els.btnArenaMute) {
    els.btnArenaMute.textContent = muted ? '🔇' : '🔊';
    els.btnArenaMute.classList.toggle('is-off', muted);
  }
  updateMusicButton();
}

function updateMusicButton() {
  if (!els.btnMusic) return;
  const off = sound.isMuted() || sound.isMusicMuted();
  els.btnMusic.classList.toggle('is-off', off);
  els.btnMusic.title = off
    ? 'Música de fundo desativada (clique para ativar)'
    : 'Música de fundo ativada (clique para pausar)';
}

function getAbilityCategoryLabel(category) {
  if (category === 'ofensiva' || category === 'offensive') return { text: 'Ofensiva', cls: 'tag-crimson' };
  if (category === 'defensiva' || category === 'defensive') return { text: 'Defensiva', cls: 'tag-gold' };
  return { text: 'Clássica', cls: 'tag-cyan' };
}

function isOffensiveAbility(abilityId) {
  const def = state.abilitiesCatalog[abilityId];
  if (def && typeof def.requiresTarget === 'boolean') return def.requiresTarget;
  return abilityId === 'nevoa' || abilityId === 'pressao';
}

// ==================== REST API ====================

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `HTTP ${res.status}`);
  }
  return res.json();
}

async function loadInitialCatalogs() {
  try {
    const [categories, abilities, modes] = await Promise.all([
      fetchJson('/api/categories').catch(() => []),
      fetchJson('/api/abilities').catch(() => null),
      fetchJson('/api/modes').catch(() => null),
    ]);

    if (Array.isArray(categories) && categories.length > 0) {
      state.categories = categories;
      renderCategoryOptions();
      renderBanChips();
    }

    if (abilities && typeof abilities === 'object') {
      const normalized = {};
      const entries = Array.isArray(abilities)
        ? abilities.map((a) => [a.id, a])
        : Object.entries(abilities);
      for (const [id, info] of entries) {
        normalized[id] = {
          ...(DEFAULT_ABILITIES[id] || {}),
          ...info,
          id: info.id || id,
          icon: info.icon || ABILITY_META_ICONS[id] || '⚡',
        };
      }
      if (Object.keys(normalized).length > 0) {
        state.abilitiesCatalog = normalized;
      }
    }

    if (modes && typeof modes === 'object') {
      state.modesCatalog = modes;
    }
  } catch (err) {
    console.warn('Erro ao carregar catálogos:', err);
  }
}

function renderCategoryOptions() {
  const isSolo = state.selectedMode === 'solo';
  if (!state.categories.length) {
    els.selectTheme.innerHTML = '<option value="">Todas as Categorias</option>';
    return;
  }

  const categoryOptions = state.categories
    .map((c) => {
      const name = typeof c === 'string' ? c : c.category;
      const count = typeof c === 'object' && c.count ? ` (${c.count} perguntas)` : '';
      return `<option value="${escapeHtml(name)}">${escapeHtml(name)}${count}</option>`;
    })
    .join('');

  if (isSolo) {
    els.selectTheme.innerHTML = `<option value="">Todas as Categorias</option>${categoryOptions}`;
    els.selectTheme.value = state.selectedTheme || '';
  } else {
    els.selectTheme.innerHTML = categoryOptions;
    if (!state.selectedTheme && state.categories[0]) {
      state.selectedTheme =
        typeof state.categories[0] === 'string'
          ? state.categories[0]
          : state.categories[0].category;
    }
    els.selectTheme.value = state.selectedTheme;
  }
}

function getAllCategoryNames() {
  return state.categories
    .map((c) => (typeof c === 'string' ? c : c?.category))
    .filter(Boolean);
}

function computeCategoryPreset(preset, allNames, currentList) {
  if (!allNames.length) return [];
  if (preset === 'all') return [...allNames];
  if (preset === 'gerais') {
    const list = allNames.filter((c) => GENERAL_CATEGORIES_SET.has(c));
    return list.length > 0 ? list : [...allNames];
  }
  if (preset === 'concurso') {
    const list = allNames.filter((c) => !GENERAL_CATEGORIES_SET.has(c));
    return list.length > 0 ? list : [...allNames];
  }
  if (preset === 'invert') {
    const currentSet = new Set(currentList || []);
    const inverted = allNames.filter((c) => !currentSet.has(c));
    return inverted.length > 0 ? inverted : null;
  }
  return [...allNames];
}

function getMatchingPresetId(allNames, activeList) {
  if (!allNames.length) return 'all';
  const activeSet = new Set(activeList);
  if (activeSet.size === allNames.length) return 'all';
  const concurso = allNames.filter((c) => !GENERAL_CATEGORIES_SET.has(c));
  if (concurso.length > 0 && activeSet.size === concurso.length && concurso.every((c) => activeSet.has(c))) {
    return 'concurso';
  }
  const gerais = allNames.filter((c) => GENERAL_CATEGORIES_SET.has(c));
  if (gerais.length > 0 && activeSet.size === gerais.length && gerais.every((c) => activeSet.has(c))) {
    return 'gerais';
  }
  return null;
}

function getActiveDuelCategories() {
  const allNames = getAllCategoryNames();
  if (!allNames.length) {
    return Array.isArray(state.duelSelectedCategories) ? [...state.duelSelectedCategories] : [];
  }
  if (!Array.isArray(state.duelSelectedCategories)) {
    return [...allNames];
  }
  const validSet = new Set(allNames);
  const filtered = state.duelSelectedCategories.filter((c) => validSet.has(c));
  return filtered.length > 0 ? allNames.filter((c) => filtered.includes(c)) : [...allNames];
}

function renderDuelCategoryFilter() {
  if (!els.duelCategoriesPicker || !els.duelCategoriesChips) return;

  const isDuel = state.selectedMode === 'duel_1v1';
  els.duelCategoriesPicker.classList.toggle('hidden', !isDuel);

  const allNames = getAllCategoryNames();
  if (!allNames.length) {
    els.duelCategoriesChips.innerHTML = '';
    return;
  }

  const activeList = getActiveDuelCategories();
  const activeSet = new Set(activeList);
  const activePreset = getMatchingPresetId(allNames, activeList);

  if (els.duelCategoriesCount) {
    els.duelCategoriesCount.textContent = `${activeList.length}/${allNames.length} ativas`;
  }

  if (els.duelCategoryPresets) {
    els.duelCategoryPresets.querySelectorAll('[data-preset]').forEach((btn) => {
      const isMatch = btn.dataset.preset === activePreset;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  els.duelCategoriesChips.innerHTML = allNames
    .map((cat) => {
      const selected = activeSet.has(cat);
      return `
        <button
          type="button"
          class="cat-toggle-btn ${selected ? 'selected' : ''}"
          data-duel-category="${escapeHtml(cat)}"
          aria-pressed="${String(selected)}"
        >
          <span class="cat-toggle-icon" aria-hidden="true">${selected ? '✓' : '○'}</span>
          <span>${escapeHtml(cat)}</span>
        </button>
      `;
    })
    .join('');
}

function renderBanChips() {
  renderDuelCategoryFilter();
  if (!els.banCategoriesPicker || !els.banCategoriesChips) return;

  const isElimination = state.selectedMode === 'elimination';
  els.banCategoriesPicker.classList.toggle('hidden', !isElimination);

  const categoryNames = getAllCategoryNames();
  const validSet = new Set(categoryNames);
  if (validSet.size > 0) {
    const filtered = state.bannedCategories.filter((c) => validSet.has(c)).slice(0, MAX_BANNED_CATEGORIES);
    if (filtered.length !== state.bannedCategories.length) {
      state.bannedCategories = filtered;
      saveBannedCategories(filtered);
    }
  }

  if (els.banCategoriesCount) {
    els.banCategoriesCount.textContent = `(${state.bannedCategories.length}/${MAX_BANNED_CATEGORIES})`;
  }
  if (els.btnClearBans) {
    els.btnClearBans.classList.toggle('hidden', state.bannedCategories.length === 0);
  }
  if (els.banPenaltyHint) {
    const totalCats = Math.max(1, categoryNames.length || 16);
    const bannedCount = state.bannedCategories.length;
    if (bannedCount > 0) {
      const pctLoss = Math.round((bannedCount / totalCats) * 100);
      els.banPenaltyHint.textContent = `⚠️ Penalidade proporcional: -${pctLoss}% nos pontos ganhos (${totalCats - bannedCount}/${totalCats} categorias ativas).`;
      els.banPenaltyHint.classList.remove('hidden');
    } else {
      els.banPenaltyHint.classList.add('hidden');
    }
  }

  if (!categoryNames.length) {
    els.banCategoriesChips.innerHTML = '';
    return;
  }

  els.banCategoriesChips.innerHTML = categoryNames
    .map((cat) => {
      const banned = state.bannedCategories.includes(cat);
      return `
        <button
          type="button"
          class="ban-chip ${banned ? 'banned' : ''}"
          data-ban-category="${escapeHtml(cat)}"
          aria-pressed="${String(banned)}"
        >
          <span>${banned ? '✕' : '○'}</span>
          <span>${escapeHtml(cat)}</span>
        </button>
      `;
    })
    .join('');
}

function getActiveExcludedCategories() {
  if (state.selectedMode !== 'elimination') return [];
  return [...state.bannedCategories];
}

function getActiveSelectedCategoriesPayload() {
  if (state.selectedMode !== 'duel_1v1') return undefined;
  const active = getActiveDuelCategories();
  return active.length > 0 ? active : undefined;
}

function updateLobbyModeUI() {
  const isSolo = state.selectedMode === 'solo';
  const isThemed = state.selectedMode === 'themed';

  els.themePicker.classList.toggle('hidden', !isThemed);
  if (els.themePickerLabel) {
    els.themePickerLabel.textContent = 'Categoria Temática:';
  }
  els.btnStartSolo.classList.toggle('hidden', !isSolo);
  els.btnQueue.classList.toggle('hidden', isSolo);
  els.btnCreateRoom.classList.toggle('hidden', isSolo);

  if (els.mobileModeSummary && els.modeCards) {
    const selectedCard = els.modeCards.querySelector(`.mode-card[data-mode="${state.selectedMode}"]`);
    const desc = selectedCard?.querySelector('p')?.textContent?.trim() || '';
    els.mobileModeSummary.textContent = desc;
  }

  renderCategoryOptions();
  renderBanChips();
}

async function refreshMyTopScores() {
  if (!els.myTopScoresBox || !els.myTopScoresList) return;
  if (!state.player) {
    els.myTopScoresBox.classList.add('hidden');
    return;
  }
  try {
    const scores = await fetchJson('/api/me/top-scores');
    const list = Array.isArray(scores) ? scores : [];
    if (!list.length) {
      els.myTopScoresBox.classList.add('hidden');
      return;
    }
    const shortMode = {
      duel_1v1: '1v1',
      elimination: 'Elim.',
      themed: 'Temático',
      solo: 'Solo',
    };
    els.myTopScoresList.innerHTML = list
      .slice(0, 5)
      .map(
        (s, idx) => `
          <li class="my-top-score-item">
            <span class="my-top-score-rank">#${idx + 1}</span>
            <strong class="my-top-score-val">${formatMoney(s.score)}</strong>
            <span class="tag ${s.mode === 'solo' ? 'tag-gold' : 'tag-cyan'}">${escapeHtml(shortMode[s.mode] || s.mode)}</span>
          </li>
        `
      )
      .join('');
    els.myTopScoresBox.classList.remove('hidden');
  } catch {
    els.myTopScoresBox.classList.add('hidden');
  }
}

async function refreshLeaderboard() {
  const tab = state.leaderboardTab;
  const isSoloTab = tab === 'solo';
  const isTop5Tab = tab === 'top5';
  if (els.leaderboardHead) {
    if (isTop5Tab) {
      els.leaderboardHead.innerHTML =
        '<tr><th>#</th><th>Jogador</th><th>Placar</th><th>Modo</th></tr>';
    } else if (isSoloTab) {
      els.leaderboardHead.innerHTML =
        '<tr><th>#</th><th>Jogador</th><th>Recorde</th><th>Partidas</th></tr>';
    } else {
      els.leaderboardHead.innerHTML =
        '<tr><th>#</th><th>Jogador</th><th>ELO</th><th>V/D</th></tr>';
    }
  }

  refreshMyTopScores();

  try {
    if (isTop5Tab) {
      const data = await fetchJson('/api/leaderboard/top-scores?limit=20');
      const rows = Array.isArray(data) ? data : [];
      if (!rows.length) {
        els.leaderboardBody.innerHTML =
          '<tr><td colspan="4" class="empty-state">Nenhum placar registrado ainda.</td></tr>';
        return;
      }
      const shortMode = {
        duel_1v1: '1v1',
        elimination: 'Elim.',
        themed: 'Temático',
        solo: 'Solo',
      };
      els.leaderboardBody.innerHTML = rows
        .map((row, idx) => {
          const isMe = state.player && row.playerId === state.player.id;
          const rankCls = idx < 3 ? `rank-${idx + 1}` : '';
          return `
            <tr class="${isMe ? 'is-me' : ''}">
              <td class="rank-num ${rankCls}">#${idx + 1}</td>
              <td><strong>${escapeHtml(row.username)}</strong></td>
              <td class="rank-num" style="color: var(--gold-bright)">${formatMoney(row.score)}</td>
              <td><span class="tag ${row.mode === 'solo' ? 'tag-gold' : 'tag-cyan'}">${escapeHtml(shortMode[row.mode] || row.mode)}</span></td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    if (isSoloTab) {
      const data = await fetchJson('/api/leaderboard/solo');
      const rows = Array.isArray(data) ? data : data.leaderboard || [];
      if (!rows.length) {
        els.leaderboardBody.innerHTML =
          '<tr><td colspan="4" class="empty-state">Nenhum recorde solo registrado ainda.</td></tr>';
        return;
      }
      els.leaderboardBody.innerHTML = rows
        .map((row, idx) => {
          const isMe = state.player && row.id === state.player.id;
          const rankCls = idx < 3 ? `rank-${idx + 1}` : '';
          return `
            <tr class="${isMe ? 'is-me' : ''}">
              <td class="rank-num ${rankCls}">#${idx + 1}</td>
              <td><strong>${escapeHtml(row.username)}</strong></td>
              <td class="rank-num" style="color: var(--gold-bright)">${formatMoney(row.best_score)}</td>
              <td>${row.solo_games ?? 0}</td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    const data = await fetchJson('/api/leaderboard');
    const players = Array.isArray(data) ? data : data.leaderboard || [];
    if (!players.length) {
      els.leaderboardBody.innerHTML =
        '<tr><td colspan="4" class="empty-state">Nenhum jogador ranqueado ainda.</td></tr>';
      return;
    }
    els.leaderboardBody.innerHTML = players
      .map((p, idx) => {
        const isMe = state.player && p.id === state.player.id;
        const rankCls = idx < 3 ? `rank-${idx + 1}` : '';
        return `
          <tr class="${isMe ? 'is-me' : ''}">
            <td class="rank-num ${rankCls}">#${idx + 1}</td>
            <td><strong>${escapeHtml(p.username)}</strong></td>
            <td class="rank-num" style="color: var(--gold-bright)">${p.elo}</td>
            <td>${p.wins ?? 0}/${p.losses ?? 0}</td>
          </tr>
        `;
      })
      .join('');
  } catch {
    els.leaderboardBody.innerHTML =
      '<tr><td colspan="4" class="empty-state">Erro ao carregar ranking.</td></tr>';
  }
}

async function refreshPublicRooms() {
  try {
    const data = await fetchJson('/api/rooms');
    const rooms = Array.isArray(data) ? data : data.rooms || [];
    if (!rooms.length) {
      els.publicRoomsList.innerHTML =
        '<p class="empty-state">Nenhuma sala aberta no momento. Crie uma sala ou entre na fila!</p>';
      return;
    }
    els.publicRoomsList.innerHTML = rooms
      .map((r) => {
        const modeName = MODE_LABELS[r.mode] || r.mode;
        const allCount = getAllCategoryNames().length || 16;
        let filterPart = '';
        if (r.theme) {
          filterPart = ` · ${escapeHtml(r.theme)}`;
        } else if (
          r.mode === 'duel_1v1' &&
          Array.isArray(r.allowedCategories) &&
          r.allowedCategories.length > 0 &&
          r.allowedCategories.length < allCount
        ) {
          filterPart = ` · ${r.allowedCategories.length}/${allCount} categorias`;
        }
        const count = r.playerCount ?? (r.players ? r.players.length : 1);
        const max = r.maxPlayers ?? 2;
        return `
          <div class="room-row">
            <div class="room-row-info">
              <div class="room-row-title">
                <span class="room-row-code">${escapeHtml(r.code)}</span>
                <span>${escapeHtml(modeName)}${filterPart}</span>
              </div>
              <span class="room-row-meta">${count}/${max} jogadores</span>
            </div>
            <button class="btn btn-outline btn-sm" type="button" data-join-code="${escapeHtml(r.code)}">
              Entrar
            </button>
          </div>
        `;
      })
      .join('');
  } catch {
    els.publicRoomsList.innerHTML =
      '<p class="empty-state">Não foi possível listar as salas abertas.</p>';
  }
}

async function refreshMyStats() {
  if (!state.player?.username) return;
  try {
    const res = await fetchJson(`/api/players/${encodeURIComponent(state.player.username)}/stats`);
    if (res?.player) {
      state.player = { ...state.player, ...res.player };
      renderPlayerIdentity();
    }
  } catch {
    // Ignore transient stats errors
  }
}

function renderPlayerIdentity() {
  if (!state.player) {
    els.profileCard?.classList.remove('is-authed');
    els.topbarPlayer.classList.add('hidden');
    els.profileStatsBadges.classList.add('hidden');
    els.googleAuthBox.classList.remove('hidden');
    els.loggedInBanner.classList.add('hidden');
    return;
  }

  els.profileCard?.classList.add('is-authed');
  els.topbarPlayer.classList.remove('hidden');
  els.btnAdmin?.classList.toggle('hidden', !state.isAdmin);
  els.topbarUsername.textContent = state.player.username;
  els.topbarElo.textContent = `${state.player.elo} ELO`;

  if (state.player.avatar_url) {
    els.topbarAvatar.src = state.player.avatar_url;
    els.topbarAvatar.classList.remove('hidden');
    els.profileAvatar.src = state.player.avatar_url;
    els.profileAvatar.classList.remove('hidden');
  } else {
    els.topbarAvatar.classList.add('hidden');
    els.profileAvatar.classList.add('hidden');
  }

  els.googleAuthBox.classList.add('hidden');
  els.loggedInBanner.classList.remove('hidden');
  els.profileDisplayName.textContent = state.player.username;
  els.profileDisplayEmail.textContent = state.player.email || 'Autenticado via Google';

  els.profileStatsBadges.classList.remove('hidden');
  els.statElo.textContent = state.player.elo;
  els.statWins.textContent = state.player.wins ?? 0;
  els.statLosses.textContent = state.player.losses ?? 0;
}

// ==================== WEBSOCKET ====================

function connectWebSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const wsUrl = `${protocol}://${location.host}/ws`;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.addEventListener('open', () => {
    state.wsConnected = true;
    els.wsStatus.classList.remove('ws-disconnected');
    els.wsStatus.classList.add('ws-connected');
    els.wsStatusText.textContent = 'Ao Vivo';
  });

  ws.addEventListener('message', (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    handleServerMessage(msg);
  });

  ws.addEventListener('close', () => {
    state.wsConnected = false;
    els.wsStatus.classList.remove('ws-connected');
    els.wsStatus.classList.add('ws-disconnected');
    els.wsStatusText.textContent = 'Reconectando...';
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = setTimeout(connectWebSocket, 1800);
  });

  ws.addEventListener('error', () => {
    // close handler will schedule reconnect
  });
}

function wsSend(payload) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    showToast('Sem conexão com o servidor. Tentando reconectar...', 'error');
    return false;
  }
  state.ws.send(JSON.stringify(payload));
  return true;
}

function ensureAuthenticated() {
  if (state.player) return true;
  showToast('Faça login com o Google antes de entrar em uma partida.', 'error');
  els.btnGoogleLogin?.focus();
  return false;
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'auth_ok': {
      state.player = msg.player;
      renderPlayerIdentity();
      refreshLeaderboard();
      refreshPublicRooms();
      break;
    }

    case 'queue_status': {
      if (msg.status === 'queued') {
        state.inQueue = true;
        els.queueBanner.classList.remove('hidden');
        const modeName = MODE_LABELS[msg.mode || state.selectedMode] || state.selectedMode;
        els.queueBannerTitle.textContent = `Na fila: ${modeName}`;
        els.queueBannerSub.textContent =
          msg.queueSize && msg.needed
            ? `${msg.queueSize}/${msg.needed} jogadores na fila...`
            : 'Aguardando adversários compatíveis...';
      } else {
        state.inQueue = false;
        els.queueBanner.classList.add('hidden');
      }
      break;
    }

    case 'match_found': {
      state.inQueue = false;
      els.queueBanner.classList.add('hidden');
      sound.correct();
      const allCount = getAllCategoryNames().length || 16;
      let extra = '';
      if (
        msg.mode === 'duel_1v1' &&
        Array.isArray(msg.allowedCategories) &&
        msg.allowedCategories.length > 0 &&
        msg.allowedCategories.length < allCount
      ) {
        const strategyLabel =
          msg.categoryMatchStrategy === 'union'
            ? 'união dos filtros'
            : 'em comum';
        extra = ` · ${msg.allowedCategories.length} categorias (${strategyLabel})`;
      }
      showToast(`Partida encontrada! Sala ${msg.code}${extra}`, 'success');
      break;
    }

    case 'room_state': {
      state.inQueue = false;
      els.queueBanner.classList.add('hidden');
      applyRoomState(msg.state);
      break;
    }

    case 'room_event': {
      const evt = msg.event;
      if (evt?.type === 'ability_used') {
        if (evt.abilityId) sound.ability(evt.abilityId);
        if (evt.blocked) {
          showToast(`🛡️ ${evt.targetName || 'Rival'} bloqueou ${evt.abilityName} de ${evt.actorName} com Escudo!`, 'info');
        } else if (evt.targetName) {
          showToast(`⚡ ${evt.actorName} usou ${evt.abilityName} em ${evt.targetName}!`, 'info');
        } else {
          showToast(`⚡ ${evt.actorName} ativou ${evt.abilityName}!`, 'info');
        }
      }
      break;
    }

    case 'left_room': {
      leaveToLobby();
      break;
    }

    case 'error': {
      showToast(msg.message || 'Erro na ação solicitada.', 'error');
      break;
    }

    default:
      break;
  }
}

// ==================== ROOM STATE RENDERING ====================

function applyRoomState(room) {
  if (!room) return;
  const prevPhase = state.lastPhase;
  const prevRound = state.lastRoundNumber;
  state.roomState = room;
  state.lastPhase = room.phase;
  state.lastRoundNumber = room.currentRound ?? null;

  if (room.question) {
    state.lastQuestion = room.question;
  }

  // Phase transition sound cues and per-round resets
  syncMusicForRoom(room);
  if (prevPhase !== room.phase) {
    state.lastTickSecond = null;
    if (room.phase === 'prep') {
      state.selectedLoadout = [];
      state.mySelectedOptionIndex = null;
      sound.click();
    } else if (room.phase === 'question') {
      state.mySelectedOptionIndex = null;
    } else if (room.phase === 'decisive_choice') {
      sound.decisiveChord();
    } else if (room.phase === 'round_result') {
      const myResult = getMyRoundResult(room);
      if (myResult) {
        if (myResult.isCorrect) sound.correct();
        else sound.wrong();
      }
    } else if (room.phase === 'finished') {
      const winnerId = room.finalSummary?.winnerId ?? room.finalSummary?.standings?.[0]?.id;
      if (state.player && winnerId === state.player.id) {
        sound.victory();
      }
      refreshMyStats();
      refreshLeaderboard();
      refreshPublicRooms();
    }
  } else if (room.phase === 'question' && prevRound !== state.lastRoundNumber) {
    state.lastTickSecond = null;
    state.mySelectedOptionIndex = null;
  }

  // Hide overlays by default; re-open as needed
  els.overlayRoundResult.classList.add('hidden');
  els.modalDecisive.classList.add('hidden');

  switch (room.phase) {
    case 'lobby':
      showScreen('roomLobby');
      renderRoomLobby(room);
      break;
    case 'prep':
      showScreen('prep');
      renderPrepPhase(room);
      break;
    case 'question':
      showScreen('arena');
      renderArena(room);
      break;
    case 'round_result':
      showScreen('arena');
      renderArena(room);
      renderRoundResultOverlay(room);
      break;
    case 'decisive_choice':
      showScreen('arena');
      renderArena(room);
      renderDecisiveModal(room);
      break;
    case 'finished':
      showScreen('postMatch');
      renderPostMatch(room);
      break;
    default:
      break;
  }

  ensureTimerLoop();
}

function getPlayers(room) {
  return room?.players || [];
}

function getMeFromRoom(room) {
  if (room?.me) return room.me;
  if (!state.player) return null;
  return getPlayers(room).find((p) => p.id === state.player.id) || null;
}

function getMyRoundResult(room) {
  const results = room?.lastRoundResult?.results || [];
  if (!state.player) return null;
  return results.find((r) => r.playerId === state.player.id) || null;
}

function renderRoomCategoriesPanel(room, isHost) {
  if (!els.roomCategoriesSection) return;
  const isDuelRoom = room.mode === 'duel_1v1' && !room.isMatchmaking;
  els.roomCategoriesSection.classList.toggle('hidden', !isDuelRoom);
  if (!isDuelRoom) return;

  const allNames = getAllCategoryNames();
  const allowed =
    Array.isArray(room.allowedCategories) && room.allowedCategories.length > 0
      ? room.allowedCategories
      : allNames;
  const totalCount = Math.max(allNames.length, allowed.length, 1);

  if (els.roomCategoriesCount) {
    els.roomCategoriesCount.textContent = `${allowed.length}/${totalCount} ativas`;
  }
  if (els.roomCategoriesRoleHint) {
    els.roomCategoriesRoleHint.textContent = isHost
      ? 'Você pode ajustar antes de iniciar'
      : 'Definido pelo anfitrião';
  }

  if (isHost && allNames.length > 0) {
    const activeSet = new Set(allowed);
    const activePreset = getMatchingPresetId(allNames, allowed);
    els.roomCategoryPresets?.classList.remove('hidden');
    els.roomCategoriesChips?.classList.remove('hidden');
    els.roomCategoriesReadonly?.classList.add('hidden');

    els.roomCategoryPresets?.querySelectorAll('[data-room-preset]').forEach((btn) => {
      const isMatch = btn.dataset.roomPreset === activePreset;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });

    if (els.roomCategoriesChips) {
      els.roomCategoriesChips.innerHTML = allNames
        .map((cat) => {
          const selected = activeSet.has(cat);
          return `
            <button
              type="button"
              class="cat-toggle-btn ${selected ? 'selected' : ''}"
              data-room-category="${escapeHtml(cat)}"
              aria-pressed="${String(selected)}"
            >
              <span class="cat-toggle-icon" aria-hidden="true">${selected ? '✓' : '○'}</span>
              <span>${escapeHtml(cat)}</span>
            </button>
          `;
        })
        .join('');
    }
  } else {
    els.roomCategoryPresets?.classList.add('hidden');
    els.roomCategoriesChips?.classList.add('hidden');
    if (els.roomCategoriesReadonly) {
      els.roomCategoriesReadonly.classList.remove('hidden');
      els.roomCategoriesReadonly.textContent =
        allowed.length >= totalCount
          ? 'Todas as categorias do banco estão ativas nesta sala.'
          : allowed.join(' · ');
    }
  }
}

// ---- 2. Room Lobby ----
function renderRoomLobby(room) {
  const players = getPlayers(room);
  const modeInfo = room.modeInfo || state.modesCatalog[room.mode] || {};
  const minPlayers = modeInfo.minPlayers ?? (room.mode === 'elimination' ? 4 : 2);
  const maxPlayers = modeInfo.maxPlayers ?? (room.mode === 'elimination' ? 8 : 2);
  const isHost = !room.hostId || (state.player && room.hostId === state.player.id);

  els.roomModeTitle.textContent = modeInfo.name || MODE_LABELS[room.mode] || room.mode;
  const bannedList = Array.isArray(room.excludedCategories) ? room.excludedCategories : [];
  const allowedList = Array.isArray(room.allowedCategories) ? room.allowedCategories : [];
  const totalCats = Math.max(getAllCategoryNames().length, allowedList.length, 16);

  if (room.theme) {
    els.roomThemeSubtitle.textContent = `Categoria: ${room.theme}`;
  } else if (room.mode === 'duel_1v1') {
    if (allowedList.length > 0 && allowedList.length < totalCats) {
      const preview =
        allowedList.length <= 3
          ? allowedList.join(', ')
          : `${allowedList.length} de ${totalCats} categorias ativas`;
      els.roomThemeSubtitle.textContent = `${preview} · 100% dos pontos`;
    } else {
      els.roomThemeSubtitle.textContent = 'Todas as categorias · 100% dos pontos · Curva de dificuldade 1 a 5';
    }
  } else if (bannedList.length > 0) {
    els.roomThemeSubtitle.textContent = `🚫 Banidas: ${bannedList.join(', ')} · Curva de dificuldade 1 a 5`;
  } else {
    els.roomThemeSubtitle.textContent = 'Todas as categorias · Curva de dificuldade 1 a 5';
  }
  els.roomCodeValue.textContent = room.code || '----';
  els.roomPlayerCount.textContent = players.length;
  els.roomPlayerMax.textContent = maxPlayers;
  els.roomMinHint.textContent =
    players.length < minPlayers
      ? `Faltam ${minPlayers - players.length} jogador(es) para iniciar (adicione Bots!)`
      : isHost
        ? 'Pronto para iniciar!'
        : 'Aguardando o anfitrião iniciar a partida...';

  renderRoomCategoriesPanel(room, isHost);

  els.roomPlayersGrid.innerHTML = players
    .map((p) => {
      const isMe = state.player && p.id === state.player.id;
      const isBot = Boolean(p.isBot || p.id < 0);
      const isRoomHost = room.hostId === p.id;
      return `
        <div class="room-player-tile ${isMe ? 'is-me' : ''}">
          <div>
            <div class="room-player-name">
              <span>${isBot ? '🤖' : '🎙️'}</span>
              <span>${escapeHtml(p.username)}</span>
              ${isMe ? '<span class="tag tag-gold">Você</span>' : ''}
              ${isRoomHost ? '<span class="tag tag-cyan">Host</span>' : ''}
            </div>
          </div>
          <span class="elo-chip">${p.elo ?? 1000} ELO</span>
        </div>
      `;
    })
    .join('');

  els.btnAddBot.disabled = players.length >= maxPlayers;
  els.btnStartMatch.disabled = players.length < minPlayers || !isHost;
}

// ---- 3. Prep Phase ----
function renderPrepPhase(room) {
  const me = getMeFromRoom(room);
  const myConfirmed = Boolean(me?.loadoutReady);
  const abilitiesList = Object.values(state.abilitiesCatalog);

  els.prepAbilitiesGrid.innerHTML = abilitiesList
    .map((ab) => {
      const selected = state.selectedLoadout.includes(ab.id);
      const badge = getAbilityCategoryLabel(ab.category);
      return `
        <button
          type="button"
          class="ability-pick-card ${selected ? 'selected' : ''}"
          data-pick-ability="${escapeHtml(ab.id)}"
          ${myConfirmed ? 'disabled' : ''}
        >
          <div class="ability-pick-top">
            <span class="ability-pick-name">${ab.icon || ABILITY_META_ICONS[ab.id] || '⚡'} ${escapeHtml(ab.name)}</span>
            <span class="tag ${badge.cls}">${badge.text}</span>
          </div>
          <p class="ability-pick-desc">${escapeHtml(ab.description)}</p>
        </button>
      `;
    })
    .join('');

  els.prepSelectedCount.textContent = state.selectedLoadout.length;
  els.btnConfirmLoadout.disabled = myConfirmed || state.selectedLoadout.length !== 3;
  els.btnConfirmLoadout.textContent = myConfirmed
    ? '✓ Build Confirmada! Aguardando rivais...'
    : `Confirmar Build (${state.selectedLoadout.length}/3)`;

  const players = getPlayers(room);
  els.prepReadyList.innerHTML = players
    .map((p) => {
      const ready = Boolean(p.loadoutReady);
      return `<span class="tag ${ready ? 'tag-emerald' : 'tag-cyan'}">${escapeHtml(p.username)}: ${ready ? 'Pronto' : 'Escolhendo...'}</span>`;
    })
    .join('');
}

// ---- 4. Live Question Arena ----
function renderArena(room) {
  const me = getMeFromRoom(room);
  const players = getPlayers(room);
  const opponents = players.filter((p) => !state.player || p.id !== state.player.id);
  const effects = room.roundEffects || me?.roundEffects || {};
  const question = room.question || state.lastQuestion;

  const roundNum = room.currentRound ?? 1;
  const totalRounds = room.totalRounds ?? 5;
  const tier = question?.tier || {};
  const multiplier = tier.multiplier ?? room.lastRoundResult?.multiplier ?? 1;
  const potLabel = tier.label || formatMoney(tier.basePoints ?? 1000);

  els.hudRound.textContent = `Rodada ${roundNum}/${totalRounds}`;
  els.hudDifficulty.textContent = formatStars(question?.difficulty || 1);
  els.hudMultiplier.textContent = `${multiplier}x`;
  els.hudMultiplier.classList.toggle('hidden', room.mode === 'solo');
  els.hudPot.textContent = potLabel;
  els.hudMyScore.textContent = formatMoney(me?.score ?? 0);

  // Shield golden aura
  els.arenaContainer.classList.toggle('shield-active', Boolean(effects.shieldActive));

  // Status Banners
  const banners = [];
  if (me && me.eliminated) {
    banners.push('<div class="status-banner banner-eliminated">💀 Você foi eliminado nesta partida. Assistindo como espectador.</div>');
  } else if (question?.isDecisive && me?.decisiveChoice === 'guarantee') {
    banners.push('<div class="status-banner banner-shield">🛡️ Você escolheu GARANTIR VANTAGEM! Seu placar está protegido nesta Pergunta do Milhão.</div>');
  }
  if (effects.shieldActive) {
    banners.push('<div class="status-banner banner-shield">🛡️ Escudo Ativo! Você está protegido contra sabotagem ou perda de pontos nesta rodada.</div>');
  }
  if (effects.fogHiddenIndex !== undefined && effects.fogHiddenIndex !== null) {
    banners.push('<div class="status-banner banner-fog">🌫️ NÉVOA! Uma alternativa foi ocultada e seu tempo foi reduzido pela metade!</div>');
  }
  if (effects.abilitiesLocked) {
    banners.push('<div class="status-banner banner-pressure">🔒 PRESSÃO! Suas Ajudas foram bloqueadas nesta rodada!</div>');
  }
  els.statusBanners.innerHTML = banners.join('');

  const isSolo = room.mode === 'solo';

  // Ensure default target for offensive abilities (highest-scoring alive rival)
  const aliveOpponents = opponents.filter((o) => !o.eliminated);
  if (
    !state.targetOpponentId ||
    !aliveOpponents.some((o) => o.id === state.targetOpponentId)
  ) {
    const leader = [...aliveOpponents].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    state.targetOpponentId = leader ? leader.id : null;
  }

  // Opponent Strip (PvP) OR Horizontal Solo Prize Ladder (Solo)
  els.opponentsStrip.classList.toggle('solo-ladder-strip', isSolo);
  if (isSolo) {
    const ladder =
      Array.isArray(room.soloLadder) && room.soloLadder.length > 0
        ? room.soloLadder
        : DEFAULT_SOLO_LADDER;
    const myRes = room.phase === 'round_result' ? getMyRoundResult(room) : null;

    els.opponentsStrip.innerHTML = `
      <div class="solo-ladder" aria-label="Escada de Premiação Solo">
        ${ladder
          .map((step, idx) => {
            const stepRound = step.round ?? idx + 1;
            const pts = Number(step.basePoints ?? step.points ?? 0);
            const isCheckpoint = Boolean(step.checkpoint);
            const isMillion = Boolean(step.isDecisive || stepRound === ladder.length);
            const shortVal =
              pts >= 1_000_000
                ? 'R$ 1M'
                : pts >= 1_000
                  ? `R$ ${Math.round(pts / 1000)}k`
                  : formatMoney(pts);
            const displayVal = isCheckpoint ? `${shortVal} 🛡️` : shortVal;

            const isCompleted =
              stepRound < roundNum ||
              (room.phase === 'round_result' && stepRound === roundNum && Boolean(myRes?.isCorrect));
            const isFailed =
              room.phase === 'round_result' &&
              stepRound === roundNum &&
              Boolean(myRes && !myRes.isCorrect && !myRes.shieldSaved);
            const isActive = stepRound === roundNum && !isCompleted && !isFailed;

            const cls = [
              'solo-step',
              isCheckpoint ? 'checkpoint' : '',
              isMillion ? 'million' : '',
              isCompleted ? 'completed' : '',
              isActive ? 'active' : '',
              isFailed ? 'failed' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const roundLabel = isCheckpoint
              ? `R${stepRound} • Seguro`
              : isMillion
                ? `R${stepRound} • Final`
                : `Rodada ${stepRound}`;

            return `
              <div class="${cls}" title="${escapeHtml(step.label || formatMoney(pts))}${isCheckpoint ? ' (Checkpoint)' : ''}">
                <span class="solo-step-round">${isCompleted ? '✓ ' : ''}${roundLabel}</span>
                <span class="solo-step-value">${displayVal}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    const activeStepEl = els.opponentsStrip.querySelector('.solo-step.active');
    if (activeStepEl && typeof activeStepEl.scrollIntoView === 'function') {
      activeStepEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  } else {
    els.opponentsStrip.innerHTML = opponents
      .map((opp) => {
        const isTargeted = opp.id === state.targetOpponentId && !opp.eliminated;
        const answered = Boolean(opp.hasAnswered);
        const statusTag = opp.eliminated
          ? '<span class="tag tag-crimson">Eliminado</span>'
          : isTargeted
            ? '<span class="tag tag-crimson">🎯 Alvo</span>'
            : '<span class="tag tag-emerald">Vivo</span>';

        return `
          <div
            class="opponent-card ${isTargeted ? 'targeted' : ''} ${opp.eliminated ? 'eliminated' : ''}"
            data-target-id="${opp.id}"
            title="Clique para mirar Ajudas Ofensivas"
          >
            <div class="opponent-top">
              <span class="opponent-name">${opp.isBot || opp.id < 0 ? '🤖 ' : ''}${escapeHtml(opp.username)}</span>
              <span class="opponent-score">${formatMoney(opp.score ?? 0)}</span>
            </div>
            <div class="opponent-meta">
              <span>${opp.elo ?? 1000} ELO</span>
              ${statusTag}
            </div>
            ${answered && room.phase === 'question' && !opp.eliminated ? '<div class="pressure-alert">⚡ Oponente respondeu! Pressão!</div>' : ''}
          </div>
        `;
      })
      .join('');
  }

  // Stop Solo button (visible when solo, score > 0, during question or round_result)
  const canStopSolo =
    isSolo &&
    (me?.score ?? 0) > 0 &&
    (room.phase === 'question' || room.phase === 'round_result');
  els.btnStopSolo.classList.toggle('hidden', !canStopSolo);
  if (canStopSolo) {
    els.btnStopSolo.textContent = `🛑 Parar e Garantir (${formatMoney(me.score)})`;
  }

  // Question & Options
  if (question) {
    els.questionCategory.textContent = question.category || 'Conhecimentos Gerais';
    els.questionDecisiveBadge.classList.toggle('hidden', !question.isDecisive);
    els.questionPrompt.textContent = question.prompt || 'Aguardando pergunta...';

    const eliminatedOptions = Array.isArray(effects.eliminatedOptions) ? effects.eliminatedOptions : [];
    const fogIndex = effects.fogHiddenIndex ?? null;
    const poll = Array.isArray(effects.pollPercentages) ? effects.pollPercentages : null;
    const hasAnswered = Boolean(me?.hasAnswered);
    const isActive = me?.isActiveThisRound !== false;
    const disabledAll = room.phase !== 'question' || hasAnswered || !isActive;

    els.optionsGrid.innerHTML = (question.options || [])
      .map((optText, idx) => {
        const isEliminated = eliminatedOptions.includes(idx);
        const isFogged = fogIndex === idx;
        const isSelected = state.mySelectedOptionIndex === idx;
        const disabled = disabledAll || isEliminated || isFogged;
        const pollVal = poll && poll[idx] !== undefined ? poll[idx] : null;

        return `
          <button
            type="button"
            class="option-btn ${isSelected ? 'selected' : ''} ${isEliminated ? 'eliminated-option' : ''} ${isFogged ? 'fogged' : ''}"
            data-answer-index="${idx}"
            ${disabled ? 'disabled' : ''}
          >
            <div class="option-main">
              <span class="option-letter">${LETTERS[idx] || idx + 1}</span>
              <span class="option-text">${escapeHtml(optText)}</span>
            </div>
            ${
              pollVal !== null
                ? `
                  <div class="poll-wrap">
                    <div class="poll-track"><div class="poll-fill" style="width:${Math.min(100, Math.max(0, pollVal))}%"></div></div>
                    <span class="poll-pct">${pollVal}%</span>
                  </div>
                `
                : ''
            }
            ${isFogged ? '<div class="fog-overlay">🌫️ Névoa!</div>' : ''}
          </button>
        `;
      })
      .join('');
  }

  // Tactical Ability Bar
  renderAbilityBar(room, me, effects, opponents, question);
}

function renderAbilityBar(room, me, effects, opponents, question) {
  const isSolo = room.mode === 'solo';
  const loadout = me?.loadout || state.selectedLoadout || [];
  const usedAbilities = new Set(me?.usedAbilities || []);
  const now = Date.now();
  const abilityWindowEndsAt = question?.abilityWindowEndsAt ?? null;
  const windowOpen =
    room.phase === 'question' &&
    me?.isActiveThisRound !== false &&
    !me?.hasAnswered &&
    (!abilityWindowEndsAt || now < abilityWindowEndsAt);

  if (effects.abilitiesLocked) {
    els.abilityWindowBadge.textContent = '🔒 Bloqueado por Pressão';
    els.abilityWindowBadge.className = 'tag tag-crimson';
  } else if (windowOpen) {
    els.abilityWindowBadge.textContent = '⚡ Janela Aberta';
    els.abilityWindowBadge.className = 'tag tag-gold';
  } else {
    els.abilityWindowBadge.textContent = 'Janela Encerrada';
    els.abilityWindowBadge.className = 'tag tag-cyan';
  }

  els.abilityTargetInfo.classList.toggle('hidden', isSolo);
  if (isSolo) {
    els.abilityTargetInfo.textContent = '';
  } else {
    const targetOpp = opponents.find((o) => o.id === state.targetOpponentId);
    els.abilityTargetInfo.textContent = targetOpp
      ? `Alvo ofensivo: ${targetOpp.username}${opponents.length > 1 ? ' (clique num rival para trocar)' : ''}`
      : '';
  }

  if (!loadout.length) {
    els.arenaAbilities.innerHTML = '<p class="empty-state">Nenhuma ajuda equipada.</p>';
    return;
  }

  els.arenaAbilities.innerHTML = loadout
    .map((abId) => {
      const def = state.abilitiesCatalog[abId] || DEFAULT_ABILITIES[abId] || { id: abId, name: abId };
      const isUsed = usedAbilities.has(abId);
      const isLocked = Boolean(effects.abilitiesLocked);
      const disabled = isUsed || isLocked || !windowOpen;
      const badge = getAbilityCategoryLabel(def.category);

      return `
        <button
          type="button"
          class="ability-cast-btn ${isUsed ? 'used' : ''} ${isLocked ? 'locked' : ''}"
          data-cast-ability="${escapeHtml(abId)}"
          ${disabled ? 'disabled' : ''}
          title="${escapeHtml(def.description || '')}"
        >
          <div class="ability-cast-left">
            <span style="font-size:1.25rem">${def.icon || ABILITY_META_ICONS[abId] || '⚡'}</span>
            <div>
              <span class="ability-cast-name">${escapeHtml(def.shortLabel || def.name)}</span>
              <span class="ability-cast-type">${isUsed ? 'Usada' : isLocked ? 'Bloqueada' : badge.text}</span>
            </div>
          </div>
          <span class="tag ${isUsed ? 'tag-cyan' : badge.cls}">${isUsed ? '✓' : 'USAR'}</span>
        </button>
      `;
    })
    .join('');
}

// ---- 5. Round Result Overlay ----
function renderRoundResultOverlay(room) {
  const result = room.lastRoundResult || {};
  const question = room.question || state.lastQuestion || {};
  const correctIdx = result.correctIndex;
  const options = question.options || [];
  const correctText =
    correctIdx !== undefined && options[correctIdx]
      ? `${LETTERS[correctIdx]} — ${options[correctIdx]}`
      : `Alternativa ${LETTERS[correctIdx] ?? ''}`;

  const me = getMeFromRoom(room);
  const meRes = getMyRoundResult(room);
  if (meRes) {
    els.resultBadge.textContent = meRes.isCorrect ? '✅ VOCÊ ACERTOU!' : '❌ RESPOSTA INCORRETA';
    els.resultBadge.style.color = meRes.isCorrect ? 'var(--emerald)' : 'var(--crimson)';
  } else {
    els.resultBadge.textContent = 'RESULTADO DA RODADA';
    els.resultBadge.style.color = 'var(--gold-bright)';
  }

  els.resultCorrectAnswer.textContent = correctText;
  els.resultExplanation.textContent = result.explanation || '';

  const rows = result.results || [];
  els.resultPlayersList.innerHTML = rows
    .map((r) => {
      const delta = Number(r.scoreDelta ?? 0);
      const deltaStr = delta > 0 ? `+${formatMoney(delta)}` : delta < 0 ? `-${formatMoney(Math.abs(delta))}` : 'R$ 0';
      const deltaCls = delta > 0 ? 'delta-pos' : delta < 0 ? 'delta-neg' : 'delta-zero';
      const badges = [];
      if (r.speedBonus > 0) badges.push(`<span class="tag tag-cyan">⚡ Velocidade +${r.speedBonus}</span>`);
      if (r.pressureBonus > 0) badges.push(`<span class="tag tag-gold">🔥 Pressão +${r.pressureBonus}</span>`);
      if (r.transferBonus > 0) badges.push(`<span class="tag tag-gold">💰 Transferência +${r.transferBonus}</span>`);
      if (r.shieldSaved) badges.push('<span class="tag tag-gold">🛡️ Escudo Protegeu</span>');
      if (r.timedOut) badges.push('<span class="tag tag-crimson">⏱️ Tempo Esgotado</span>');
      if (r.eliminatedNow) badges.push('<span class="tag tag-crimson">💀 Eliminado</span>');

      return `
        <div class="result-player-row ${r.isCorrect ? 'correct' : 'wrong'}">
          <div>
            <strong>${escapeHtml(r.username || 'Jogador')}</strong>
            <div class="result-player-badges">${badges.join('')}</div>
          </div>
          <div style="text-align:right">
            <div class="${deltaCls}">${deltaStr}</div>
            <div style="font-size:0.78rem;color:var(--text-secondary)">Total: ${formatMoney(r.newScore ?? 0)}</div>
          </div>
        </div>
      `;
    })
    .join('');

  const isSolo = room.mode === 'solo';
  const soloStillAlive =
    isSolo &&
    (!meRes || meRes.isCorrect || meRes.shieldSaved) &&
    (room.currentRound ?? 0) < (room.totalRounds ?? DEFAULT_SOLO_LADDER.length);
  const canStopOverlay = soloStillAlive && (me?.score ?? 0) > 0;
  els.btnStopSoloOverlay.classList.toggle('hidden', !canStopOverlay);
  if (canStopOverlay) {
    els.btnStopSoloOverlay.textContent = `🛑 Parar e Garantir (${formatMoney(me.score)})`;
  }

  const ack = room.roundResultAck || null;
  const isWaitingRival = Boolean(ack?.meReady && (ack?.requiredCount ?? 1) > 1);
  const canClickContinue = ack ? ack.canContinue !== false && !ack.meReady : true;
  if (els.btnRoundResultContinue) {
    els.btnRoundResultContinue.disabled = !canClickContinue;
    if (isWaitingRival) {
      els.btnRoundResultContinue.textContent = `Aguardando adversário (${ack.readyCount}/${ack.requiredCount})...`;
    } else if (ack && ack.canContinue === false) {
      els.btnRoundResultContinue.textContent = `Aguardando jogadores (${ack.readyCount}/${ack.requiredCount})...`;
    } else if (ack?.nextAction === 'finish') {
      els.btnRoundResultContinue.textContent = 'Ver Resultado Final';
    } else if (ack?.nextAction === 'decisive_choice') {
      els.btnRoundResultContinue.textContent = 'Ir para Pergunta do Milhão';
    } else {
      els.btnRoundResultContinue.textContent = 'Continuar';
    }
  }
  if (els.btnRoundResultClose) {
    els.btnRoundResultClose.disabled = !canClickContinue;
    els.btnRoundResultClose.classList.toggle('hidden', Boolean(ack && ack.canContinue === false));
  }

  updateRoundResultCountdownText(room);
  els.overlayRoundResult.classList.remove('hidden');
}

function updateRoundResultCountdownText(room) {
  if (!els.resultCountdown || !room) return;
  const remSec = room.phaseEndsAt
    ? Math.max(0, Math.ceil((room.phaseEndsAt - Date.now()) / 1000))
    : 60;
  const ack = room.roundResultAck || null;
  const multiHuman = Boolean(ack && ack.requiredCount > 1);

  if (multiHuman && ack.meReady) {
    els.resultCountdown.textContent = `Aguardando adversário (${ack.readyCount}/${ack.requiredCount}) · fecha em ${remSec}s`;
  } else if (multiHuman && ack.canContinue === false) {
    els.resultCountdown.textContent = `Aguardando jogadores (${ack.readyCount}/${ack.requiredCount}) · fecha em ${remSec}s`;
  } else if (multiHuman && ack.readyCount > 0) {
    els.resultCountdown.textContent = `${ack.readyCount}/${ack.requiredCount} pronto · fecha automaticamente em ${remSec}s`;
  } else {
    els.resultCountdown.textContent = `Fecha automaticamente em ${remSec}s · Enter para continuar`;
  }
}

// ---- 6. Decisive Choice Modal (Pergunta do Milhão) ----
function renderDecisiveModal(room) {
  const me = getMeFromRoom(room);
  const myChoice = me?.decisiveChoice || null;
  const disabled = Boolean(myChoice || me?.eliminated);
  const isSolo = room.mode === 'solo';

  if (els.decisiveDesc && els.decisiveRiskTitle && els.decisiveRiskSub) {
    if (isSolo) {
      const cpScore = room.soloCheckpointScore || 0;
      const fallbackText = cpScore > 0
        ? `se errar sem Escudo, você garante pelo menos ${formatMoney(cpScore)} (Porto Seguro)`
        : 'se errar sem Escudo, você leva metade do placar acumulado';
      els.decisiveDesc.innerHTML = `Chegou a última rodada! Você pode encarar a <strong>Pergunta de R$ 1.000.000</strong> (${fallbackText}) ou parar agora e garantir seu prêmio atual.`;
      els.decisiveRiskTitle.textContent = '🔥 ARRISCAR R$ 1.000.000';
      els.decisiveRiskSub.textContent = 'Prêmio máximo da Escada Solo';
    } else {
      els.decisiveDesc.innerHTML = 'Chegou o momento da verdade. Você pode dobrar a aposta com <strong>multiplicador 2.5x</strong> (se errar, perde 50% do placar sem Escudo) ou garantir sua pontuação atual com segurança.';
      els.decisiveRiskTitle.textContent = '🔥 ARRISCAR TUDO (2.5x)';
      els.decisiveRiskSub.textContent = 'Prêmio máximo — alto risco';
    }
  }

  els.btnDecisiveRisk.disabled = disabled;
  els.btnDecisiveGuarantee.disabled = disabled;

  const players = getPlayers(room).filter((p) => !p.eliminated);
  els.decisiveStatusList.innerHTML = players
    .map((p) => {
      const choice = p.decisiveChoice;
      const label =
        choice === 'risk'
          ? 'Arriscou!'
          : choice === 'guarantee'
            ? 'Garantiu!'
            : choice === 'locked'
              ? 'Decidido!'
              : 'Decidindo...';
      const cls =
        choice === 'risk'
          ? 'tag-gold'
          : choice === 'guarantee' || choice === 'locked'
            ? 'tag-cyan'
            : 'tag-crimson';
      return `<span class="tag ${cls}">${escapeHtml(p.username)}: ${label}</span>`;
    })
    .join('');

  els.modalDecisive.classList.remove('hidden');
}

// ---- 7. Post-Match Screen ----
function renderPostMatch(room) {
  const isSolo = room.mode === 'solo';
  const standings =
    room.finalSummary?.standings ||
    [...getPlayers(room)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  els.btnPlaySoloAgain.classList.toggle('hidden', !isSolo);

  if (isSolo) {
    const soloSummary = room.finalSummary?.soloSummary || {};
    const me = getMeFromRoom(room) || standings[0] || {};
    const finalScore = soloSummary.finalScore ?? me.score ?? 0;
    const reachedMillion = Boolean(soloSummary.reachedMillion || finalScore >= 1_000_000);
    const stoppedEarly = Boolean(soloSummary.stoppedEarly || me.decisiveChoice === 'guarantee');
    const roundsCompleted = soloSummary.roundsCompleted ?? room.currentRound ?? 0;
    const totalRounds = room.totalRounds ?? DEFAULT_SOLO_LADDER.length;

    if (reachedMillion) {
      els.postMatchHeadline.textContent = 'Você Conquistou o Milhão!';
    } else if (stoppedEarly) {
      els.postMatchHeadline.textContent = 'Prêmio Garantido!';
    } else {
      els.postMatchHeadline.textContent = 'Fim do Desafio Solo';
    }

    els.postMatchSub.textContent = `Modo: ${room.modeInfo?.name || MODE_LABELS.solo}${room.theme ? ` • ${room.theme}` : ''}`;

    const metaTags = [
      `<span class="tag tag-cyan">${roundsCompleted}/${totalRounds} Rodadas</span>`,
    ];
    if (soloSummary.checkpointReached) {
      const cpLabel = soloSummary.checkpointScore
        ? `🛡️ Porto Seguro ${formatMoney(soloSummary.checkpointScore)}`
        : '🛡️ Porto Seguro Alcançado';
      metaTags.push(`<span class="tag tag-gold">${cpLabel}</span>`);
    }
    if (stoppedEarly && !reachedMillion) {
      metaTags.push('<span class="tag tag-emerald">🛑 Parou com Segurança</span>');
    }

    els.postMatchPodium.innerHTML = `
      <div class="solo-prize-card">
        <span class="solo-prize-label">PRÊMIO FINAL SOLO</span>
        <div class="solo-prize-amount">${formatMoney(finalScore)}</div>
        <div class="solo-prize-meta">${metaTags.join('')}</div>
      </div>
    `;
    return;
  }

  const winner = standings[0];
  const isMeWinner = Boolean(state.player && winner && winner.id === state.player.id);

  els.postMatchHeadline.textContent = isMeWinner
    ? 'Você Venceu o Duelo de Risco!'
    : `${winner?.username || 'Campeão'} Venceu a Partida!`;
  els.postMatchSub.textContent = `Modo: ${room.modeInfo?.name || MODE_LABELS[room.mode] || room.mode}${room.theme ? ` • ${room.theme}` : ''}`;

  els.postMatchPodium.innerHTML = standings
    .map((p, idx) => {
      const rank = p.finalRank ?? idx + 1;
      const eloDelta = Number(p.eloDelta ?? 0);
      const eloText = eloDelta > 0 ? `+${eloDelta} ELO` : `${eloDelta} ELO`;
      const eloCls = eloDelta > 0 ? 'tag-emerald' : eloDelta < 0 ? 'tag-crimson' : 'tag-cyan';
      const isBot = Boolean(p.isBot || p.id < 0);

      return `
        <div class="podium-row ${rank === 1 ? 'winner' : ''}">
          <div class="podium-left">
            <span class="podium-rank rank-${rank}">#${rank}</span>
            <div>
              <strong>${isBot ? '🤖 ' : ''}${escapeHtml(p.username)}</strong>
              ${p.eliminatedRound ? `<div style="font-size:0.76rem;color:var(--text-muted)">Eliminado na rodada ${p.eliminatedRound}</div>` : ''}
            </div>
          </div>
          <div class="podium-right">
            <span style="font-family:var(--font-mono);font-weight:800;color:var(--gold-bright)">${formatMoney(p.score ?? 0)}</span>
            ${!isBot ? `<span class="tag ${eloCls}">${eloText}</span>` : '<span class="tag tag-cyan">BOT</span>'}
          </div>
        </div>
      `;
    })
    .join('');
}

// ==================== TIMERS LOOP ====================

function ensureTimerLoop() {
  if (state.timerInterval) return;
  state.timerInterval = setInterval(updateTimersUI, 80);
}

function updateTimersUI() {
  const room = state.roomState;
  if (!room) return;
  const now = Date.now();

  if (room.phase === 'prep' && room.phaseEndsAt) {
    const remSec = Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000));
    els.prepTimer.textContent = `${remSec}s`;
  } else if (room.phase === 'question') {
    const effects = room.roundEffects || room.me?.roundEffects || {};
    const q = room.question;
    const startedAt = q?.questionStartedAt || room.phaseStartedAt || now;
    const baseEnd = q?.roundEndsAt || room.phaseEndsAt || startedAt + 36000;
    const effectiveEnd = effects.effectiveDeadlineAt || baseEnd;
    const totalMs = Math.max(1000, effectiveEnd - startedAt);
    const remMs = Math.max(0, effectiveEnd - now);
    const pct = Math.max(0, Math.min(100, (remMs / totalMs) * 100));
    const remSec = Math.ceil(remMs / 1000);

    els.hudTimerText.textContent = `${remSec}s`;
    els.timerBarFill.style.width = `${pct}%`;

    const isFogged = Boolean(effects.fogHiddenIndex !== undefined && effects.fogHiddenIndex !== null);
    const isUrgent = remSec <= 5;
    els.timerBarWrap.classList.toggle('fog-hit', isFogged);
    els.timerBarWrap.classList.toggle('urgent', isUrgent);
    els.hudTimerText.classList.toggle('urgent', isUrgent || isFogged);

    if (remSec > 0 && remSec <= 5 && state.lastTickSecond !== remSec) {
      state.lastTickSecond = remSec;
      sound.tick(remSec <= 3);
    }

    // Update ability window badge live
    if (q?.abilityWindowEndsAt && now >= q.abilityWindowEndsAt && !effects.abilitiesLocked) {
      if (els.abilityWindowBadge.textContent.includes('Aberta')) {
        els.abilityWindowBadge.textContent = 'Janela Encerrada';
        els.abilityWindowBadge.className = 'tag tag-cyan';
        els.arenaAbilities.querySelectorAll('button').forEach((b) => {
          b.disabled = true;
        });
      }
    }
  } else if (room.phase === 'decisive_choice' && room.phaseEndsAt) {
    const remSec = Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000));
    els.decisiveTimer.textContent = `${remSec}s`;
  } else if (room.phase === 'round_result' && room.phaseEndsAt) {
    updateRoundResultCountdownText(room);
  }
}

function leaveToLobby() {
  state.roomState = null;
  state.lastQuestion = null;
  state.mySelectedOptionIndex = null;
  state.lastPhase = null;
  state.selectedLoadout = [];
  state.targetOpponentId = null;
  els.overlayRoundResult.classList.add('hidden');
  els.modalDecisive.classList.add('hidden');
  showScreen('lobby');
  refreshLeaderboard();
  refreshPublicRooms();
  refreshMyStats();
}

// ==================== EVENT LISTENERS ====================

function bindEvents() {
  updateMuteButton();
  els.btnMute.addEventListener('click', () => {
    sound.toggleMute();
    updateMuteButton();
    if (!sound.isMuted()) sound.click();
  });

  if (els.btnArenaMute) {
    els.btnArenaMute.addEventListener('click', () => {
      sound.toggleMute();
      updateMuteButton();
      if (!sound.isMuted()) sound.click();
    });
  }

  function closeSafeExitModal() {
    els.modalSafeExit?.classList.add('hidden');
  }

  function openSafeExitModal() {
    const room = state.roomState;
    if (!room || !room.roomId || !els.modalSafeExit) return;
    const isSolo = room.mode === 'solo';
    const me = getMeFromRoom(room);
    const score = Number(me?.score ?? 0);

    if (isSolo && score > 0 && (room.phase === 'question' || room.phase === 'round_result' || room.phase === 'decisive_choice')) {
      els.safeExitTitle.textContent = 'Saída Segura — Garantir Prêmio?';
      els.safeExitDesc.innerHTML = `Você acumulou <strong>${formatMoney(score)}</strong> nesta partida Solo. Ao sair agora, seu prêmio será <strong>garantido e registrado</strong> no seu histórico e Top 5!`;
      els.btnSafeExitConfirm.textContent = `🛡️ Garantir ${formatMoney(score)} e Sair`;
    } else if (isSolo) {
      els.safeExitTitle.textContent = 'Sair do Modo Solo?';
      els.safeExitDesc.textContent = 'Você ainda não acumulou pontos nesta rodada. Pode voltar ao lobby agora sem penalidade.';
      els.btnSafeExitConfirm.textContent = 'Sair para o Lobby';
    } else {
      els.safeExitTitle.textContent = 'Sair da Partida PvP?';
      els.safeExitDesc.textContent = 'Ao sair de uma partida em andamento, sua participação será encerrada com segurança para que os demais jogadores continuem sem espera.';
      els.btnSafeExitConfirm.textContent = 'Confirmar Saída';
    }

    els.modalSafeExit.classList.remove('hidden');
  }

  if (els.btnArenaLeave) {
    els.btnArenaLeave.addEventListener('click', () => {
      sound.click();
      openSafeExitModal();
    });
  }

  if (els.btnPrepLeave) {
    els.btnPrepLeave.addEventListener('click', () => {
      sound.click();
      openSafeExitModal();
    });
  }

  if (els.btnSafeExitCancel) {
    els.btnSafeExitCancel.addEventListener('click', () => {
      sound.click();
      closeSafeExitModal();
    });
  }

  if (els.modalSafeExit) {
    els.modalSafeExit.addEventListener('click', (e) => {
      if (e.target === els.modalSafeExit) {
        closeSafeExitModal();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.modalSafeExit && !els.modalSafeExit.classList.contains('hidden')) {
      closeSafeExitModal();
    }
  });

  if (els.btnSafeExitConfirm) {
    els.btnSafeExitConfirm.addEventListener('click', () => {
      const room = state.roomState;
      closeSafeExitModal();
      if (!room?.roomId) return;
      sound.click();

      const isSolo = room.mode === 'solo';
      const me = getMeFromRoom(room);
      const score = Number(me?.score ?? 0);

      if (isSolo && score > 0 && (room.phase === 'question' || room.phase === 'round_result')) {
        // Cash out safely and display final prize summary
        wsSend({ type: 'stop_solo', roomId: room.roomId });
        showToast(`Prêmio de ${formatMoney(score)} garantido com segurança!`, 'success');
        return;
      }

      wsSend({ type: 'leave_room', roomId: room.roomId });
      state.roomState = null;
      els.overlayRoundResult?.classList.add('hidden');
      els.modalDecisive?.classList.add('hidden');
      showScreen('lobby');
      refreshLeaderboard();
      refreshPublicRooms();
      showToast(
        isSolo && score > 0
          ? `Saída segura concluída! Prêmio de ${formatMoney(score)} registrado.`
          : 'Você saiu da partida com segurança.',
        'info'
      );
    });
  }

  window.addEventListener('beforeunload', (e) => {
    if (document.body.classList.contains('in-match') && state.roomState && state.roomState.phase !== 'finished') {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  if (els.btnMusic) {
    els.btnMusic.addEventListener('click', () => {
      if (sound.isMuted()) {
        sound.setMuted(false);
        sound.setMusicMuted(false);
      } else {
        sound.toggleMusic();
      }
      updateMuteButton();
      if (!sound.isMuted()) sound.click();
    });
  }

  // Logout
  els.btnLogout.addEventListener('click', async () => {
    sound.click();
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    state.player = null;
    state.roomState = null;
    state.inQueue = false;
    if (state.ws) {
      state.ws.close();
      state.ws = null;
    }
    renderPlayerIdentity();
    showScreen('lobby');
    showToast('Você saiu da sua conta Google.', 'info');
  });

  // Mode Selection
  els.modeCards.addEventListener('click', (e) => {
    const card = e.target.closest('.mode-card');
    if (!card) return;
    sound.click();
    const prevMode = state.selectedMode;
    state.selectedMode = card.dataset.mode;
    if (state.selectedMode === 'solo' && prevMode !== 'solo') {
      state.selectedTheme = '';
    }
    els.modeCards.querySelectorAll('.mode-card').forEach((c) => {
      c.classList.toggle('selected', c === card);
    });
    updateLobbyModeUI();
  });

  els.selectTheme.addEventListener('change', () => {
    state.selectedTheme = els.selectTheme.value;
    renderBanChips();
  });

  if (els.duelCategoryPresets) {
    els.duelCategoryPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const preset = btn.dataset.preset;
      const allNames = getAllCategoryNames();
      if (!allNames.length) return;
      sound.click();

      const next = computeCategoryPreset(preset, allNames, getActiveDuelCategories());
      if (!next || next.length === 0) {
        showToast('Mantenha pelo menos 1 categoria ativa no Duelo 1v1.', 'info');
        return;
      }
      state.duelSelectedCategories = next.length === allNames.length ? null : next;
      saveDuelSelectedCategories(state.duelSelectedCategories);
      renderDuelCategoryFilter();
    });
  }

  if (els.duelCategoriesChips) {
    els.duelCategoriesChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-duel-category]');
      if (!btn) return;
      const cat = btn.dataset.duelCategory;
      const allNames = getAllCategoryNames();
      if (!cat || !allNames.length) return;
      sound.click();

      const current = new Set(getActiveDuelCategories());
      if (current.has(cat)) {
        if (current.size <= 1) {
          showToast('Selecione pelo menos 1 categoria para o Duelo 1v1.', 'info');
          return;
        }
        current.delete(cat);
      } else {
        current.add(cat);
      }

      const ordered = allNames.filter((c) => current.has(c));
      state.duelSelectedCategories = ordered.length === allNames.length ? null : ordered;
      saveDuelSelectedCategories(state.duelSelectedCategories);
      renderDuelCategoryFilter();
    });
  }

  if (els.roomCategoryPresets) {
    els.roomCategoryPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-room-preset]');
      if (!btn || !state.roomState) return;
      const allNames = getAllCategoryNames();
      if (!allNames.length) return;
      sound.click();

      const current = Array.isArray(state.roomState.allowedCategories) && state.roomState.allowedCategories.length > 0
        ? state.roomState.allowedCategories
        : allNames;
      const next = computeCategoryPreset(btn.dataset.roomPreset, allNames, current);
      if (!next || next.length === 0) {
        showToast('Mantenha pelo menos 1 categoria ativa na sala.', 'info');
        return;
      }
      wsSend({
        type: 'update_room_categories',
        roomId: state.roomState.roomId,
        selectedCategories: next,
      });
    });
  }

  if (els.roomCategoriesChips) {
    els.roomCategoriesChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-room-category]');
      if (!btn || !state.roomState) return;
      const cat = btn.dataset.roomCategory;
      const allNames = getAllCategoryNames();
      if (!cat || !allNames.length) return;
      sound.click();

      const currentList =
        Array.isArray(state.roomState.allowedCategories) && state.roomState.allowedCategories.length > 0
          ? state.roomState.allowedCategories
          : allNames;
      const current = new Set(currentList);
      if (current.has(cat)) {
        if (current.size <= 1) {
          showToast('Selecione pelo menos 1 categoria para o Duelo 1v1.', 'info');
          return;
        }
        current.delete(cat);
      } else {
        current.add(cat);
      }
      const ordered = allNames.filter((c) => current.has(c));
      wsSend({
        type: 'update_room_categories',
        roomId: state.roomState.roomId,
        selectedCategories: ordered,
      });
    });
  }

  if (els.banCategoriesChips) {
    els.banCategoriesChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ban-category]');
      if (!btn) return;
      const cat = btn.dataset.banCategory;
      if (!cat) return;
      sound.click();

      const idx = state.bannedCategories.indexOf(cat);
      if (idx !== -1) {
        state.bannedCategories.splice(idx, 1);
      } else {
        if (state.bannedCategories.length >= MAX_BANNED_CATEGORIES) {
          showToast(`Você pode banir no máximo ${MAX_BANNED_CATEGORIES} categorias.`, 'info');
          return;
        }
        state.bannedCategories.push(cat);
      }
      saveBannedCategories(state.bannedCategories);
      renderBanChips();
    });
  }

  if (els.btnClearBans) {
    els.btnClearBans.addEventListener('click', () => {
      sound.click();
      state.bannedCategories = [];
      saveBannedCategories([]);
      renderBanChips();
    });
  }

  // Start Solo Match (all categories mandatory)
  els.btnStartSolo.addEventListener('click', () => {
    if (!ensureAuthenticated()) return;
    sound.click();
    wsSend({ type: 'start_solo' });
  });

  // Queue
  els.btnQueue.addEventListener('click', () => {
    if (!ensureAuthenticated()) return;
    sound.click();
    wsSend({
      type: 'queue_join',
      mode: state.selectedMode,
      theme: state.selectedMode === 'themed' ? state.selectedTheme || null : null,
      excludedCategories: getActiveExcludedCategories(),
      selectedCategories: getActiveSelectedCategoriesPayload(),
    });
  });

  els.btnLeaveQueue.addEventListener('click', () => {
    sound.click();
    wsSend({ type: 'queue_leave' });
  });

  // Create Private Room
  els.btnCreateRoom.addEventListener('click', () => {
    if (!ensureAuthenticated()) return;
    sound.click();
    wsSend({
      type: 'create_room',
      mode: state.selectedMode,
      theme: state.selectedMode === 'themed' ? state.selectedTheme || null : null,
      excludedCategories: getActiveExcludedCategories(),
      selectedCategories: getActiveSelectedCategoriesPayload(),
    });
  });

  // Join by Code
  els.joinCodeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!ensureAuthenticated()) return;
    const code = els.inputRoomCode.value.trim().toUpperCase();
    if (!code) {
      showToast('Digite o código da sala.', 'error');
      return;
    }
    sound.click();
    wsSend({
      type: 'join_room',
      code,
      excludedCategories: getActiveExcludedCategories(),
      selectedCategories: getActiveSelectedCategoriesPayload(),
    });
  });

  // Join from Public Rooms list
  els.publicRoomsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-join-code]');
    if (!btn) return;
    if (!ensureAuthenticated()) return;
    sound.click();
    wsSend({
      type: 'join_room',
      code: btn.dataset.joinCode,
      excludedCategories: getActiveExcludedCategories(),
      selectedCategories: getActiveSelectedCategoriesPayload(),
    });
  });

  els.btnRefreshRooms.addEventListener('click', () => {
    sound.click();
    refreshPublicRooms();
  });

  els.btnRefreshLeaderboard.addEventListener('click', () => {
    sound.click();
    refreshLeaderboard();
  });

  // Leaderboard Tabs (PvP ELO vs Solo Records)
  if (els.leaderboardTabs) {
    els.leaderboardTabs.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-lb-tab]');
      if (!tabBtn) return;
      const tab = tabBtn.dataset.lbTab;
      if (tab === state.leaderboardTab) return;
      sound.click();
      state.leaderboardTab = tab;
      els.leaderboardTabs.querySelectorAll('[data-lb-tab]').forEach((btn) => {
        const isActive = btn === tabBtn;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      refreshLeaderboard();
    });
  }

  // Room Lobby actions
  els.btnCopyCode.addEventListener('click', async () => {
    const code = els.roomCodeValue.textContent;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Código ${code} copiado!`, 'success');
    } catch {
      showToast(`Código da sala: ${code}`, 'info');
    }
  });

  els.btnAddBot.addEventListener('click', () => {
    if (!state.roomState) return;
    sound.click();
    wsSend({ type: 'add_bot', roomId: state.roomState.roomId });
  });

  els.btnStartMatch.addEventListener('click', () => {
    if (!state.roomState) return;
    sound.click();
    wsSend({ type: 'start_match', roomId: state.roomState.roomId });
  });

  els.btnLeaveRoom.addEventListener('click', () => {
    sound.click();
    if (state.roomState) {
      wsSend({ type: 'leave_room', roomId: state.roomState.roomId });
    }
    leaveToLobby();
  });

  // Prep Phase ability selection
  els.prepAbilitiesGrid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-pick-ability]');
    if (!card || card.disabled) return;
    const abId = card.dataset.pickAbility;
    const idx = state.selectedLoadout.indexOf(abId);
    if (idx >= 0) {
      state.selectedLoadout.splice(idx, 1);
    } else if (state.selectedLoadout.length < 3) {
      state.selectedLoadout.push(abId);
    } else {
      showToast('Você só pode escolher 3 Ajudas! Desmarque uma para trocar.', 'info');
      return;
    }
    sound.click();
    if (state.roomState) renderPrepPhase(state.roomState);
  });

  els.btnConfirmLoadout.addEventListener('click', () => {
    if (!state.roomState || state.selectedLoadout.length !== 3) return;
    sound.answerLock();
    wsSend({
      type: 'select_loadout',
      roomId: state.roomState.roomId,
      abilities: [...state.selectedLoadout],
    });
  });

  // Arena: Target opponent selection
  els.opponentsStrip.addEventListener('click', (e) => {
    const card = e.target.closest('[data-target-id]');
    if (!card || card.classList.contains('eliminated')) return;
    state.targetOpponentId = Number(card.dataset.targetId);
    sound.click();
    if (state.roomState) renderArena(state.roomState);
  });

  // Arena: Submit Answer
  els.optionsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-answer-index]');
    if (!btn || btn.disabled || !state.roomState) return;
    const optionIndex = Number(btn.dataset.answerIndex);
    state.mySelectedOptionIndex = optionIndex;
    sound.answerLock();
    wsSend({
      type: 'submit_answer',
      roomId: state.roomState.roomId,
      optionIndex,
    });
    renderArena(state.roomState);
  });

  // Arena: Cast Tactical Ability
  els.arenaAbilities.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cast-ability]');
    if (!btn || btn.disabled || !state.roomState) return;
    const abilityId = btn.dataset.castAbility;
    sound.ability(abilityId);
    const payload = {
      type: 'use_ability',
      roomId: state.roomState.roomId,
      abilityId,
    };
    if (isOffensiveAbility(abilityId) && state.targetOpponentId !== null) {
      payload.targetId = state.targetOpponentId;
    }
    wsSend(payload);
  });

  // Arena & Round Result Overlay: Stop Solo & Cash Out
  const handleStopSolo = () => {
    if (!state.roomState) return;
    sound.answerLock();
    wsSend({
      type: 'stop_solo',
      roomId: state.roomState.roomId || state.roomState.id,
    });
  };
  els.btnStopSolo.addEventListener('click', handleStopSolo);
  els.btnStopSoloOverlay.addEventListener('click', handleStopSolo);

  // Round Result Overlay: Continue / Close (Button, X, Enter key)
  const handleContinueRoundResult = () => {
    const room = state.roomState;
    if (!room || room.phase !== 'round_result') return;
    const ack = room.roundResultAck || null;
    if (ack && (ack.meReady || ack.canContinue === false)) return;
    if (els.btnRoundResultContinue?.disabled) return;

    sound.click();
    if (els.btnRoundResultContinue) els.btnRoundResultContinue.disabled = true;
    if (els.btnRoundResultClose) els.btnRoundResultClose.disabled = true;
    wsSend({
      type: 'continue_round_result',
      roomId: room.roomId || room.id,
    });
  };

  if (els.btnRoundResultContinue) {
    els.btnRoundResultContinue.addEventListener('click', handleContinueRoundResult);
  }
  if (els.btnRoundResultClose) {
    els.btnRoundResultClose.addEventListener('click', handleContinueRoundResult);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!els.overlayRoundResult || els.overlayRoundResult.classList.contains('hidden')) return;
    if (state.roomState?.phase !== 'round_result') return;

    // Do not intercept Enter when another modal is open or user is typing in a field
    const higherModalOpen = ['modal-safe-exit', 'modal-feedback', 'modal-tutorial'].some((id) => {
      const el = $(id);
      return el && !el.classList.contains('hidden');
    });
    if (higherModalOpen) return;

    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active === els.btnStopSoloOverlay)
    ) {
      return;
    }

    e.preventDefault();
    handleContinueRoundResult();
  });

  // Decisive Choice Modal
  els.btnDecisiveRisk.addEventListener('click', () => {
    if (!state.roomState) return;
    sound.answerLock();
    wsSend({
      type: 'decisive_choice',
      roomId: state.roomState.roomId,
      decision: 'risk',
    });
  });

  els.btnDecisiveGuarantee.addEventListener('click', () => {
    if (!state.roomState) return;
    sound.answerLock();
    wsSend({
      type: 'decisive_choice',
      roomId: state.roomState.roomId,
      decision: 'guarantee',
    });
  });

  // Post Match: Play Solo Again (all categories mandatory)
  els.btnPlaySoloAgain.addEventListener('click', () => {
    if (!ensureAuthenticated()) return;
    sound.click();
    wsSend({ type: 'start_solo' });
  });

  // Post Match Back to Lobby
  els.btnBackLobby.addEventListener('click', () => {
    sound.click();
    if (state.roomState) {
      wsSend({ type: 'leave_room', roomId: state.roomState.roomId });
    }
    leaveToLobby();
  });
}

// ==================== BOOTSTRAP ====================

async function init() {
  bindEvents();
  updateLobbyModeUI();

  const urlParams = new URLSearchParams(window.location.search);
  const authError = urlParams.get('auth_error');
  if (authError) {
    const messages = {
      oauth_not_configured: 'Google OAuth ainda não foi configurado no servidor.',
      access_denied: 'Login com Google cancelado.',
      invalid_state: 'Sessão de login expirada. Tente entrar com o Google novamente.',
    };
    showToast(messages[authError] || 'Falha na autenticação com Google. Tente novamente.', 'error');
    window.history.replaceState({}, '', '/');
  }

  try {
    const me = await apiGet('/api/me');
    if (me && me.oauthConfigured === false) {
      els.oauthWarning.classList.remove('hidden');
    }
    if (me && me.authenticated && me.player) {
      state.player = me.player;
      state.isAdmin = Boolean(me.isAdmin);
    }
  } catch {
    // Handled gracefully
  }

  if (els.mobileLobbyNav) {
    els.mobileLobbyNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.mobile-nav-btn');
      if (!btn) return;
      const tab = btn.dataset.mobileTab;
      if (!tab) return;
      sound.click();
      els.screens.lobby.dataset.mobileTab = tab;
      els.mobileLobbyNav.querySelectorAll('.mobile-nav-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (tab === 'rooms') refreshPublicRooms();
      if (tab === 'ranking') refreshLeaderboard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  renderPlayerIdentity();
  await loadInitialCatalogs();
  refreshLeaderboard();
  refreshPublicRooms();
  connectWebSocket();

  // Periodic refresh of public rooms while in lobby
  setInterval(() => {
    if (!state.roomState) {
      refreshPublicRooms();
    }
  }, 8000);
}

init();

// ==================== PWA REGISTRATION & INSTALL PROMPT ====================

let deferredInstallPrompt = null;
const btnInstallPwa = document.getElementById('btn-install-pwa');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore SW registration failure in unsupported/private contexts
    });
  });
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  btnInstallPwa?.classList.remove('hidden');
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  btnInstallPwa?.classList.add('hidden');
  showToast('Duelo de Risco instalado no seu dispositivo!', 'success');
});

if (btnInstallPwa) {
  btnInstallPwa.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    sound.click();
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {
      // Ignore choice errors
    }
    deferredInstallPrompt = null;
    btnInstallPwa.classList.add('hidden');
  });
}

// ==================== INTERACTIVE TUTORIAL (COMO JOGAR) ====================

const TUTORIAL_SEEN_KEY = 'ddr_tutorial_seen';
const modalTutorial = document.getElementById('modal-tutorial');
const btnTutorial = document.getElementById('btn-tutorial');
const btnTutorialClose = document.getElementById('btn-tutorial-close');
const btnTutorialPrev = document.getElementById('btn-tutorial-prev');
const btnTutorialNext = document.getElementById('btn-tutorial-next');
const tutorialStepBadge = document.getElementById('tutorial-step-badge');
const tutorialDots = document.getElementById('tutorial-dots');

let tutorialStepIndex = 0;
const tutorialSteps = modalTutorial ? Array.from(modalTutorial.querySelectorAll('.tutorial-step')) : [];

function renderTutorialStep(index) {
  if (!tutorialSteps.length) return;
  tutorialStepIndex = Math.max(0, Math.min(tutorialSteps.length - 1, index));

  tutorialSteps.forEach((stepEl, i) => {
    stepEl.classList.toggle('active', i === tutorialStepIndex);
  });

  if (tutorialStepBadge) {
    tutorialStepBadge.textContent = `PASSO ${tutorialStepIndex + 1} DE ${tutorialSteps.length}`;
  }

  if (tutorialDots) {
    tutorialDots.querySelectorAll('.tutorial-dot').forEach((dot, i) => {
      dot.classList.toggle('active', i === tutorialStepIndex);
    });
  }

  if (btnTutorialPrev) {
    btnTutorialPrev.disabled = tutorialStepIndex === 0;
  }

  if (btnTutorialNext) {
    btnTutorialNext.textContent =
      tutorialStepIndex === tutorialSteps.length - 1 ? 'Entendi, Vamos Jogar!' : 'Próximo →';
  }
}

function openTutorial(startStep = 0) {
  if (!modalTutorial) return;
  renderTutorialStep(startStep);
  modalTutorial.classList.remove('hidden');
}

function closeTutorial() {
  if (!modalTutorial) return;
  modalTutorial.classList.add('hidden');
  localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
}

if (btnTutorial) {
  btnTutorial.addEventListener('click', () => {
    sound.click();
    openTutorial(0);
  });
}

const btnBanHelp = document.getElementById('btn-ban-help');
if (btnBanHelp) {
  btnBanHelp.addEventListener('click', () => {
    sound.click();
    openTutorial(4);
  });
}

if (els.btnDuelFilterHelp) {
  els.btnDuelFilterHelp.addEventListener('click', () => {
    sound.click();
    openTutorial(4);
  });
}

if (btnTutorialClose) {
  btnTutorialClose.addEventListener('click', () => {
    sound.click();
    closeTutorial();
  });
}

if (btnTutorialPrev) {
  btnTutorialPrev.addEventListener('click', () => {
    sound.click();
    renderTutorialStep(tutorialStepIndex - 1);
  });
}

if (btnTutorialNext) {
  btnTutorialNext.addEventListener('click', () => {
    sound.click();
    if (tutorialStepIndex >= tutorialSteps.length - 1) {
      closeTutorial();
    } else {
      renderTutorialStep(tutorialStepIndex + 1);
    }
  });
}

if (tutorialDots) {
  tutorialDots.addEventListener('click', (e) => {
    const dot = e.target.closest('.tutorial-dot');
    if (!dot) return;
    sound.click();
    renderTutorialStep(Number(dot.dataset.tutorialGoto) || 0);
  });
}

if (modalTutorial) {
  modalTutorial.addEventListener('click', (e) => {
    if (e.target === modalTutorial) {
      closeTutorial();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (modalTutorial.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeTutorial();
    if (e.key === 'ArrowRight' && tutorialStepIndex < tutorialSteps.length - 1) {
      renderTutorialStep(tutorialStepIndex + 1);
    }
    if (e.key === 'ArrowLeft' && tutorialStepIndex > 0) {
      renderTutorialStep(tutorialStepIndex - 1);
    }
  });

  // Show tutorial once automatically on first visit
  if (!localStorage.getItem(TUTORIAL_SEEN_KEY)) {
    openTutorial(0);
  }
}

// ==================== USER FEEDBACK MODAL ====================

const RATING_LABELS = {
  1: '1 — Ruim',
  2: '2 — Regular',
  3: '3 — Bom',
  4: '4 — Muito bom',
  5: '5 — Excelente',
};

const modalFeedback = document.getElementById('modal-feedback');
const btnFeedbackTopbar = document.getElementById('btn-feedback');
const btnFeedbackPostMatch = document.getElementById('btn-post-match-feedback');
const btnFeedbackClose = document.getElementById('btn-feedback-close');
const btnFeedbackCancel = document.getElementById('btn-feedback-cancel');
const btnFeedbackSubmit = document.getElementById('btn-feedback-submit');
const formFeedback = document.getElementById('form-feedback');
const feedbackStarsEl = document.getElementById('feedback-stars');
const feedbackRatingLabel = document.getElementById('feedback-rating-label');
const feedbackTypeGroup = document.getElementById('feedback-type-group');
const feedbackMessageEl = document.getElementById('feedback-message');
const feedbackCharCount = document.getElementById('feedback-char-count');
const feedbackSenderMeta = document.getElementById('feedback-sender-meta');
const feedbackFormError = document.getElementById('feedback-form-error');

const feedbackState = {
  rating: 0,
  category: 'suggestion',
  contextScreen: 'topbar',
  contextMode: null,
  submitting: false,
};

function renderFeedbackStars(previewRating = 0) {
  if (!feedbackStarsEl) return;
  const shown = previewRating || feedbackState.rating;
  feedbackStarsEl.querySelectorAll('.star-btn').forEach((btn) => {
    const val = Number(btn.dataset.rating);
    const active = val <= shown;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(val === feedbackState.rating));
  });
  if (feedbackRatingLabel) {
    feedbackRatingLabel.textContent = shown
      ? RATING_LABELS[shown]
      : 'Selecione de 1 a 5 estrelas';
  }
}

function renderFeedbackType() {
  if (!feedbackTypeGroup) return;
  feedbackTypeGroup.querySelectorAll('[data-fb-type]').forEach((btn) => {
    const active = btn.dataset.fbType === feedbackState.category;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setFeedbackError(message) {
  if (!feedbackFormError) return;
  if (!message) {
    feedbackFormError.textContent = '';
    feedbackFormError.classList.add('hidden');
  } else {
    feedbackFormError.textContent = message;
    feedbackFormError.classList.remove('hidden');
  }
}

function openFeedbackModal(source = 'topbar') {
  if (!modalFeedback) return;
  feedbackState.rating = 0;
  feedbackState.category = 'suggestion';
  feedbackState.contextScreen = source === 'post_match' ? 'post_match' : 'topbar';
  feedbackState.contextMode = state.roomState?.mode || state.selectedMode || null;
  feedbackState.submitting = false;

  if (feedbackMessageEl) feedbackMessageEl.value = '';
  if (feedbackCharCount) feedbackCharCount.textContent = '0 / 1000';
  setFeedbackError('');
  renderFeedbackStars(0);
  renderFeedbackType();

  if (feedbackSenderMeta) {
    const sender = state.player?.username ? state.player.username : 'Visitante';
    const modeLabel = feedbackState.contextMode
      ? MODE_LABELS[feedbackState.contextMode] || feedbackState.contextMode
      : null;
    feedbackSenderMeta.textContent =
      source === 'post_match' && modeLabel
        ? `Enviando como ${sender} · Partida: ${modeLabel}`
        : `Enviando como ${sender} · Sua opinião ajuda a melhorar o jogo`;
  }

  if (btnFeedbackSubmit) {
    btnFeedbackSubmit.disabled = false;
    btnFeedbackSubmit.textContent = 'Enviar Feedback';
  }

  modalFeedback.classList.remove('hidden');
}

function closeFeedbackModal() {
  if (!modalFeedback) return;
  modalFeedback.classList.add('hidden');
}

if (btnFeedbackTopbar) {
  btnFeedbackTopbar.addEventListener('click', () => {
    sound.click();
    openFeedbackModal('topbar');
  });
}

if (btnFeedbackPostMatch) {
  btnFeedbackPostMatch.addEventListener('click', () => {
    sound.click();
    openFeedbackModal('post_match');
  });
}

if (btnFeedbackClose) {
  btnFeedbackClose.addEventListener('click', () => {
    sound.click();
    closeFeedbackModal();
  });
}

if (btnFeedbackCancel) {
  btnFeedbackCancel.addEventListener('click', () => {
    sound.click();
    closeFeedbackModal();
  });
}

if (modalFeedback) {
  modalFeedback.addEventListener('click', (e) => {
    if (e.target === modalFeedback) closeFeedbackModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalFeedback.classList.contains('hidden')) {
      closeFeedbackModal();
    }
  });
}

if (feedbackStarsEl) {
  feedbackStarsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.star-btn');
    if (!btn) return;
    sound.click();
    feedbackState.rating = Number(btn.dataset.rating) || 0;
    setFeedbackError('');
    renderFeedbackStars(0);
  });
  feedbackStarsEl.addEventListener('mouseover', (e) => {
    const btn = e.target.closest('.star-btn');
    if (!btn) return;
    renderFeedbackStars(Number(btn.dataset.rating) || 0);
  });
  feedbackStarsEl.addEventListener('mouseleave', () => {
    renderFeedbackStars(0);
  });
}

if (feedbackTypeGroup) {
  feedbackTypeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fb-type]');
    if (!btn) return;
    sound.click();
    feedbackState.category = btn.dataset.fbType || 'suggestion';
    setFeedbackError('');
    renderFeedbackType();
  });
}

if (feedbackMessageEl) {
  feedbackMessageEl.addEventListener('input', () => {
    const len = feedbackMessageEl.value.length;
    if (feedbackCharCount) feedbackCharCount.textContent = `${len} / 1000`;
    if (len >= 10) setFeedbackError('');
  });
}

if (formFeedback) {
  formFeedback.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (feedbackState.submitting) return;

    const message = (feedbackMessageEl?.value || '').trim();
    if (feedbackState.rating < 1 || feedbackState.rating > 5) {
      setFeedbackError('Selecione uma nota de 1 a 5 estrelas.');
      return;
    }
    if (message.length < 10) {
      setFeedbackError('Escreva pelo menos 10 caracteres na sua mensagem.');
      feedbackMessageEl?.focus();
      return;
    }

    feedbackState.submitting = true;
    setFeedbackError('');
    if (btnFeedbackSubmit) {
      btnFeedbackSubmit.disabled = true;
      btnFeedbackSubmit.textContent = 'Enviando...';
    }

    try {
      await fetchJson('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: feedbackState.rating,
          category: feedbackState.category,
          message,
          contextMode: feedbackState.contextMode,
          contextScreen: feedbackState.contextScreen,
        }),
      });
      sound.correct();
      closeFeedbackModal();
      showToast('Feedback enviado com sucesso! Obrigado por contribuir.', 'success');
    } catch (err) {
      setFeedbackError(err.message || 'Não foi possível enviar seu feedback.');
    } finally {
      feedbackState.submitting = false;
      if (btnFeedbackSubmit) {
        btnFeedbackSubmit.disabled = false;
        btnFeedbackSubmit.textContent = 'Enviar Feedback';
      }
    }
  });
}
