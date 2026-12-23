const MODE_LABELS = {
  duel_1v1: 'Duelo 1v1',
  elimination: 'Eliminação',
  themed: 'Temático',
  solo: 'Solo — Escada do Milhão',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const FEEDBACK_CATEGORY_LABELS = {
  suggestion: 'Sugestão',
  bug: 'Bug / Erro',
  question_issue: 'Erro em Pergunta',
  praise: 'Elogio',
};

const FEEDBACK_STATUS_LABELS = {
  new: 'Novo',
  in_review: 'Em análise',
  resolved: 'Resolvido',
  archived: 'Arquivado',
};

const state = {
  admin: null,
  activeTab: 'overview',
  categories: [],
  questionsPage: 1,
  questionsTotalPages: 1,
  questionsCache: new Map(),
  playersPage: 1,
  playersTotalPages: 1,
  playersCache: new Map(),
  matchesPage: 1,
  matchesTotalPages: 1,
  feedbackPage: 1,
  feedbackTotalPages: 1,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(val) {
  return `R$ ${Number(val || 0).toLocaleString('pt-BR')}`;
}

function formatDate(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderStars(diff) {
  const n = Math.max(1, Math.min(5, Number(diff) || 1));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function toast(message, type = 'info') {
  const container = $('admin-toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

// ---- Auth & Bootstrap ----
async function checkAuth() {
  try {
    const me = await api('/api/me');
    $('gate-loading').classList.add('hidden');

    if (!me.authenticated) {
      $('gate-login').classList.remove('hidden');
      if (!me.oauthConfigured) {
        $('gate-oauth-warn').classList.remove('hidden');
      }
      return;
    }

    if (!me.isAdmin) {
      $('denied-email').textContent = me.player?.email || me.player?.username || 'conta atual';
      $('gate-denied').classList.remove('hidden');
      return;
    }

    state.admin = me.player;
    $('admin-name').textContent = me.player.username;
    $('admin-email').textContent = me.player.email || '';
    if (me.player.avatar_url) {
      $('admin-avatar').src = me.player.avatar_url;
      $('admin-avatar').classList.remove('hidden');
    }
    $('admin-owner-pill').classList.remove('hidden');
    $('btn-admin-logout').classList.remove('hidden');

    $('admin-gate').classList.add('hidden');
    $('admin-app').classList.remove('hidden');

    await loadCategories();
    await loadOverview();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function doLogout() {
  try {
    await api('/api/logout', { method: 'POST' });
    window.location.reload();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Tabs ----
function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });

  if (tabName === 'overview') loadOverview();
  if (tabName === 'questions') loadQuestions();
  if (tabName === 'players') loadPlayers();
  if (tabName === 'rooms') loadRooms();
  if (tabName === 'matches') loadMatches();
  if (tabName === 'feedback') loadFeedbacks();
}

// ---- Categories ----
async function loadCategories() {
  try {
    const cats = await api('/api/categories');
    state.categories = Array.isArray(cats)
      ? cats.map((c) => (typeof c === 'string' ? c : c.category)).filter(Boolean)
      : [];

    const filterSel = $('q-filter-category');
    const prev = filterSel.value;
    filterSel.innerHTML =
      '<option value="">Todas as categorias</option>' +
      state.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    filterSel.value = prev;

    const dl = $('categories-datalist');
    dl.innerHTML = state.categories.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('');
  } catch {
    // non-fatal
  }
}

// ---- Tab 1: Overview ----
async function loadOverview() {
  try {
    const data = await api('/api/admin/overview');
    $('kpi-players').textContent = Number(data.totalPlayers || 0).toLocaleString('pt-BR');
    $('kpi-questions').textContent = Number(data.totalQuestions || 0).toLocaleString('pt-BR');
    $('kpi-matches').textContent = Number(data.totalMatches || 0).toLocaleString('pt-BR');
    $('kpi-matches-sub').textContent = `${data.pvpMatches || 0} PvP • ${data.soloMatches || 0} Solo`;
    $('kpi-online').textContent = Number(data.onlinePlayers || 0).toLocaleString('pt-BR');
    $('kpi-live-sub').textContent = `${data.activeRoomsCount || 0} salas • ${data.queuedPlayersCount || 0} na fila`;
    updateFeedbackNavBadge(data.feedbackStats?.newCount || 0);

    const maxCat = Math.max(1, ...(data.questionsByCategory || []).map((c) => c.count));
    $('chart-categories').innerHTML = (data.questionsByCategory || [])
      .map(
        (c) => `
        <div class="bar-row">
          <span>${escapeHtml(c.category)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((c.count / maxCat) * 100)}%"></div></div>
          <span class="bar-count">${c.count}</span>
        </div>
      `
      )
      .join('') || '<p class="subtitle">Sem dados.</p>';

    const maxDiff = Math.max(1, ...(data.questionsByDifficulty || []).map((d) => d.count));
    $('chart-difficulties').innerHTML = (data.questionsByDifficulty || [])
      .map(
        (d) => `
        <div class="bar-row">
          <span>Nível ${d.difficulty} (${renderStars(d.difficulty)})</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((d.count / maxDiff) * 100)}%"></div></div>
          <span class="bar-count">${d.count}</span>
        </div>
      `
      )
      .join('') || '<p class="subtitle">Sem dados.</p>';

    const matches = data.recentMatches || [];
    $('overview-recent-matches').innerHTML = matches.length
      ? matches
          .map(
            (m) => `
          <tr>
            <td><span class="badge ${m.mode === 'solo' ? 'badge-gold' : 'badge-cyan'}">${escapeHtml(MODE_LABELS[m.mode] || m.mode)}</span></td>
            <td>${escapeHtml(m.theme || 'Geral')}</td>
            <td>${escapeHtml(m.winnerUsername || '—')}</td>
            <td>${m.playerCount ?? 0}</td>
            <td>${formatMoney(m.topScore)}</td>
            <td>${formatDate(m.finishedAt || m.createdAt)}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="6" class="empty-cell">Nenhuma partida registrada ainda.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Tab 2: Questions CRUD ----
async function loadQuestions() {
  try {
    const params = new URLSearchParams({
      page: String(state.questionsPage),
      limit: '25',
    });
    const q = $('q-search').value.trim();
    const cat = $('q-filter-category').value;
    const diff = $('q-filter-difficulty').value;
    if (q) params.set('q', q);
    if (cat) params.set('category', cat);
    if (diff) params.set('difficulty', diff);

    const data = await api(`/api/admin/questions?${params.toString()}`);
    state.questionsTotalPages = data.totalPages || 1;
    state.questionsCache.clear();
    for (const item of data.items) {
      state.questionsCache.set(item.id, item);
    }

    $('q-count-label').textContent = `${data.total} pergunta(s) encontrada(s)`;
    $('q-page-label').textContent = `Página ${data.page} / ${state.questionsTotalPages}`;
    $('q-prev').disabled = data.page <= 1;
    $('q-next').disabled = data.page >= state.questionsTotalPages;

    $('questions-tbody').innerHTML = data.items.length
      ? data.items
          .map(
            (item) => `
          <tr>
            <td>#${item.id}</td>
            <td><span class="badge badge-cyan">${escapeHtml(item.category)}</span></td>
            <td title="Nível ${item.difficulty}">${renderStars(item.difficulty)}</td>
            <td class="prompt-cell">${escapeHtml(item.prompt)}</td>
            <td class="correct-opt">${OPTION_LETTERS[item.correctIndex]}: ${escapeHtml(item.options[item.correctIndex] || '')}</td>
            <td>
              <div class="actions-cell">
                <button class="btn btn-outline btn-xs" type="button" data-q-edit="${item.id}">Editar</button>
                <button class="btn btn-danger btn-xs" type="button" data-q-del="${item.id}">Excluir</button>
              </div>
            </td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="6" class="empty-cell">Nenhuma pergunta encontrada.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openQuestionModal(question = null) {
  $('mq-id').value = question ? String(question.id) : '';
  $('mq-title').textContent = question ? `Editar Pergunta #${question.id}` : 'Nova Pergunta';
  $('mq-category').value = question ? question.category : state.categories[0] || '';
  $('mq-difficulty').value = question ? String(question.difficulty) : '3';
  $('mq-prompt').value = question ? question.prompt : '';
  for (let i = 0; i < 4; i += 1) {
    $(`mq-opt-${i}`).value = question ? question.options[i] || '' : '';
  }
  $('mq-correct').value = question ? String(question.correctIndex) : '0';
  $('mq-explanation').value = question ? question.explanation : '';
  $('modal-question').classList.remove('hidden');
}

function closeQuestionModal() {
  $('modal-question').classList.add('hidden');
}

async function saveQuestion(ev) {
  ev.preventDefault();
  const id = $('mq-id').value;
  const payload = {
    category: $('mq-category').value.trim(),
    difficulty: Number($('mq-difficulty').value),
    prompt: $('mq-prompt').value.trim(),
    options: [0, 1, 2, 3].map((i) => $(`mq-opt-${i}`).value.trim()),
    correctIndex: Number($('mq-correct').value),
    explanation: $('mq-explanation').value.trim(),
  };

  try {
    if (id) {
      await api(`/api/admin/questions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      toast(`Pergunta #${id} atualizada.`, 'success');
    } else {
      await api('/api/admin/questions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      toast('Nova pergunta criada com sucesso.', 'success');
    }
    closeQuestionModal();
    await loadCategories();
    await loadQuestions();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteQuestion(id) {
  if (!window.confirm(`Excluir permanentemente a pergunta #${id}?`)) return;
  try {
    await api(`/api/admin/questions/${id}`, { method: 'DELETE' });
    toast(`Pergunta #${id} removida.`, 'success');
    await loadQuestions();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Tab 3: Players ----
async function loadPlayers() {
  try {
    const params = new URLSearchParams({
      page: String(state.playersPage),
      limit: '25',
    });
    const q = $('p-search').value.trim();
    if (q) params.set('q', q);

    const data = await api(`/api/admin/players?${params.toString()}`);
    state.playersTotalPages = data.totalPages || 1;
    state.playersCache.clear();
    for (const p of data.items) {
      state.playersCache.set(p.id, p);
    }

    $('p-count-label').textContent = `${data.total} jogador(es)`;
    $('p-page-label').textContent = `Página ${data.page} / ${state.playersTotalPages}`;
    $('p-prev').disabled = data.page <= 1;
    $('p-next').disabled = data.page >= state.playersTotalPages;

    $('players-tbody').innerHTML = data.items.length
      ? data.items
          .map((p) => {
            const isSelf = state.admin && p.id === state.admin.id;
            return `
              <tr>
                <td>#${p.id}</td>
                <td>
                  <div class="player-cell">
                    ${p.avatar_url ? `<img class="mini-avatar" src="${escapeHtml(p.avatar_url)}" alt="" referrerpolicy="no-referrer" />` : ''}
                    <strong>${escapeHtml(p.username)}</strong>
                    ${isSelf ? '<span class="badge badge-gold">OWNER</span>' : ''}
                  </div>
                </td>
                <td>${escapeHtml(p.email || '—')}</td>
                <td><strong>${p.elo}</strong></td>
                <td>${p.wins} / ${p.losses}</td>
                <td>${formatMoney(p.best_solo_score)}</td>
                <td>${p.matches_played ?? 0}</td>
                <td>
                  <div class="actions-cell">
                    <button class="btn btn-outline btn-xs" type="button" data-p-edit="${p.id}">Editar</button>
                    <button class="btn btn-outline btn-xs" type="button" data-p-reset="${p.id}">Resetar</button>
                    ${isSelf ? '' : `<button class="btn btn-danger btn-xs" type="button" data-p-del="${p.id}">Excluir</button>`}
                  </div>
                </td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="8" class="empty-cell">Nenhum jogador encontrado.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openPlayerModal(player) {
  $('mp-id').value = String(player.id);
  $('mp-username').value = player.username;
  $('mp-elo').value = String(player.elo ?? 1000);
  $('mp-wins').value = String(player.wins ?? 0);
  $('mp-losses').value = String(player.losses ?? 0);
  $('mp-points').value = String(player.total_points ?? 0);
  $('modal-player').classList.remove('hidden');
}

function closePlayerModal() {
  $('modal-player').classList.add('hidden');
}

async function savePlayer(ev) {
  ev.preventDefault();
  const id = $('mp-id').value;
  const payload = {
    username: $('mp-username').value.trim(),
    elo: Number($('mp-elo').value),
    wins: Number($('mp-wins').value),
    losses: Number($('mp-losses').value),
    total_points: Number($('mp-points').value),
  };
  try {
    await api(`/api/admin/players/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    toast(`Jogador #${id} atualizado.`, 'success');
    closePlayerModal();
    await loadPlayers();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function resetPlayer(id) {
  if (!window.confirm(`Resetar ELO (1000), vitórias, derrotas e pontos do jogador #${id}?`)) return;
  try {
    await api(`/api/admin/players/${id}/reset-stats`, { method: 'POST' });
    toast(`Estatísticas do jogador #${id} resetadas.`, 'success');
    await loadPlayers();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deletePlayer(id) {
  if (!window.confirm(`Excluir permanentemente o jogador #${id} e suas sessões?`)) return;
  try {
    await api(`/api/admin/players/${id}`, { method: 'DELETE' });
    toast(`Jogador #${id} excluído.`, 'success');
    await loadPlayers();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Tab 4: Live Rooms ----
async function loadRooms() {
  try {
    const data = await api('/api/admin/rooms');
    const s = data.liveStats || {};
    $('rooms-live-banner').innerHTML = `
      <span class="badge badge-emerald">🟢 ${s.onlinePlayers || 0} Online</span>
      <span class="badge badge-gold">🏟️ ${s.activeRoomsCount || 0} Salas Ativas</span>
      <span class="badge badge-cyan">⏳ ${s.queuedPlayersCount || 0} na Fila</span>
    `;

    const rooms = data.rooms || [];
    $('rooms-grid').innerHTML = rooms.length
      ? rooms
          .map(
            (r) => `
          <div class="glass-card room-card">
            <div class="room-card-top">
              <div>
                <span class="room-code">${escapeHtml(r.code)}</span>
                <span class="badge ${r.mode === 'solo' ? 'badge-gold' : 'badge-cyan'}">${escapeHtml(MODE_LABELS[r.mode] || r.mode)}</span>
              </div>
              <span class="badge badge-emerald">${escapeHtml(r.phase)} • R${r.currentRound}/${r.totalRounds}</span>
            </div>
            <div class="subtitle">
              ${r.theme ? `Tema: ${escapeHtml(r.theme)} • ` : ''}${r.isPrivate ? 'Privada' : 'Pública'} • ${r.playerCount}/${r.maxPlayers} jogadores
            </div>
            <div class="room-players-list">
              ${(r.players || [])
                .map(
                  (p) => `
                <div class="room-player-row">
                  <span>${p.isBot ? '🤖 ' : ''}${escapeHtml(p.username)} ${p.connected ? '' : '(offline)'}</span>
                  <strong>${formatMoney(p.score)}</strong>
                </div>
              `
                )
                .join('')}
            </div>
            <button class="btn btn-danger btn-sm" type="button" data-room-close="${escapeHtml(r.roomId)}">
              Encerrar Sala
            </button>
          </div>
        `
          )
          .join('')
      : '<div class="glass-card section-card empty-cell">Nenhuma sala ativa no momento.</div>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function closeRoom(roomId) {
  if (!window.confirm('Encerrar esta sala ativa imediatamente? Os jogadores serão removidos.')) return;
  try {
    await api(`/api/admin/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' });
    toast('Sala encerrada com sucesso.', 'success');
    await loadRooms();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Tab 5: Matches ----
async function loadMatches() {
  try {
    const params = new URLSearchParams({
      page: String(state.matchesPage),
      limit: '20',
    });
    const mode = $('m-filter-mode').value;
    if (mode) params.set('mode', mode);

    const data = await api(`/api/admin/matches?${params.toString()}`);
    state.matchesTotalPages = data.totalPages || 1;
    $('m-count-label').textContent = `${data.total} partida(s)`;
    $('m-page-label').textContent = `Página ${data.page} / ${state.matchesTotalPages}`;
    $('m-prev').disabled = data.page <= 1;
    $('m-next').disabled = data.page >= state.matchesTotalPages;

    $('matches-tbody').innerHTML = data.items.length
      ? data.items
          .map((m) => {
            const playersStr = (m.players || [])
              .map((p) => `${escapeHtml(p.username)} (${formatMoney(p.score)})`)
              .join(' • ');
            return `
              <tr>
                <td><span class="badge ${m.mode === 'solo' ? 'badge-gold' : 'badge-cyan'}">${escapeHtml(MODE_LABELS[m.mode] || m.mode)}</span></td>
                <td>${escapeHtml(m.theme || 'Geral')}</td>
                <td><strong>${escapeHtml(m.winnerUsername || '—')}</strong></td>
                <td>${playersStr || '—'}</td>
                <td>${formatDate(m.finishedAt || m.createdAt)}</td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="5" class="empty-cell">Nenhuma partida encontrada.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---- Event Bindings ----
function bindEvents() {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('btn-admin-logout').addEventListener('click', doLogout);
  $('btn-denied-logout').addEventListener('click', doLogout);
  $('btn-refresh-overview').addEventListener('click', loadOverview);

  // Questions
  $('btn-new-question').addEventListener('click', () => openQuestionModal(null));
  $('mq-close').addEventListener('click', closeQuestionModal);
  $('mq-cancel').addEventListener('click', closeQuestionModal);
  $('form-question').addEventListener('submit', saveQuestion);

  $('btn-q-search').addEventListener('click', () => {
    state.questionsPage = 1;
    loadQuestions();
  });
  $('q-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.questionsPage = 1;
      loadQuestions();
    }
  });
  $('q-prev').addEventListener('click', () => {
    if (state.questionsPage > 1) {
      state.questionsPage -= 1;
      loadQuestions();
    }
  });
  $('q-next').addEventListener('click', () => {
    if (state.questionsPage < state.questionsTotalPages) {
      state.questionsPage += 1;
      loadQuestions();
    }
  });
  $('questions-tbody').addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-q-edit]');
    if (editBtn) {
      const q = state.questionsCache.get(Number(editBtn.dataset.qEdit));
      if (q) openQuestionModal(q);
      return;
    }
    const delBtn = e.target.closest('[data-q-del]');
    if (delBtn) {
      deleteQuestion(Number(delBtn.dataset.qDel));
    }
  });

  // Players
  $('mp-close').addEventListener('click', closePlayerModal);
  $('mp-cancel').addEventListener('click', closePlayerModal);
  $('form-player').addEventListener('submit', savePlayer);
  $('btn-p-search').addEventListener('click', () => {
    state.playersPage = 1;
    loadPlayers();
  });
  $('p-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.playersPage = 1;
      loadPlayers();
    }
  });
  $('p-prev').addEventListener('click', () => {
    if (state.playersPage > 1) {
      state.playersPage -= 1;
      loadPlayers();
    }
  });
  $('p-next').addEventListener('click', () => {
    if (state.playersPage < state.playersTotalPages) {
      state.playersPage += 1;
      loadPlayers();
    }
  });
  $('players-tbody').addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-p-edit]');
    if (editBtn) {
      const p = state.playersCache.get(Number(editBtn.dataset.pEdit));
      if (p) openPlayerModal(p);
      return;
    }
    const resetBtn = e.target.closest('[data-p-reset]');
    if (resetBtn) {
      resetPlayer(Number(resetBtn.dataset.pReset));
      return;
    }
    const delBtn = e.target.closest('[data-p-del]');
    if (delBtn) {
      deletePlayer(Number(delBtn.dataset.pDel));
    }
  });

  // Live Rooms
  $('btn-refresh-rooms').addEventListener('click', loadRooms);
  $('rooms-grid').addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-room-close]');
    if (closeBtn) {
      closeRoom(closeBtn.dataset.roomClose);
    }
  });

  // Matches
  $('btn-m-refresh').addEventListener('click', () => {
    state.matchesPage = 1;
    loadMatches();
  });
  $('m-filter-mode').addEventListener('change', () => {
    state.matchesPage = 1;
    loadMatches();
  });
  $('m-prev').addEventListener('click', () => {
    if (state.matchesPage > 1) {
      state.matchesPage -= 1;
      loadMatches();
    }
  });
  $('m-next').addEventListener('click', () => {
    if (state.matchesPage < state.matchesTotalPages) {
      state.matchesPage += 1;
      loadMatches();
    }
  });

  // Feedbacks
  $('btn-f-refresh').addEventListener('click', () => {
    loadFeedbacks();
  });
  $('btn-f-search').addEventListener('click', () => {
    state.feedbackPage = 1;
    loadFeedbacks();
  });
  $('f-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.feedbackPage = 1;
      loadFeedbacks();
    }
  });
  $('f-filter-status').addEventListener('change', () => {
    state.feedbackPage = 1;
    loadFeedbacks();
  });
  $('f-filter-category').addEventListener('change', () => {
    state.feedbackPage = 1;
    loadFeedbacks();
  });
  $('f-prev').addEventListener('click', () => {
    if (state.feedbackPage > 1) {
      state.feedbackPage -= 1;
      loadFeedbacks();
    }
  });
  $('f-next').addEventListener('click', () => {
    if (state.feedbackPage < state.feedbackTotalPages) {
      state.feedbackPage += 1;
      loadFeedbacks();
    }
  });
  $('feedback-list').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-fb-status]');
    if (!sel) return;
    updateFeedbackStatus(Number(sel.dataset.fbStatus), sel.value);
  });
  $('feedback-list').addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-fb-del]');
    if (!delBtn) return;
    deleteFeedbackItem(Number(delBtn.dataset.fbDel));
  });
}

function updateFeedbackNavBadge(newCount) {
  const badge = $('nav-feedback-badge');
  if (!badge) return;
  const count = Number(newCount || 0);
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count <= 0);
}

async function loadFeedbacks() {
  const listEl = $('feedback-list');
  try {
    const params = new URLSearchParams({
      page: String(state.feedbackPage),
      limit: '20',
    });
    const q = $('f-search').value.trim();
    const status = $('f-filter-status').value;
    const category = $('f-filter-category').value;
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (category) params.set('category', category);

    const data = await api(`/api/admin/feedback?${params.toString()}`);
    state.feedbackTotalPages = data.totalPages || 1;

    const stats = data.stats || {};
    $('fb-kpi-total').textContent = Number(stats.total || 0).toLocaleString('pt-BR');
    $('fb-kpi-new').textContent = Number(stats.newCount || 0).toLocaleString('pt-BR');
    $('fb-kpi-avg').textContent =
      stats.avgRating != null ? `${Number(stats.avgRating).toFixed(1)} ★` : '—';
    updateFeedbackNavBadge(stats.newCount || 0);

    $('f-count-label').textContent = `${data.total || 0} feedback(s)`;
    $('f-page-label').textContent = `Página ${data.page || 1} / ${state.feedbackTotalPages}`;
    $('f-prev').disabled = (data.page || 1) <= 1;
    $('f-next').disabled = (data.page || 1) >= state.feedbackTotalPages;

    const items = data.items || [];
    if (!items.length) {
      listEl.innerHTML =
        '<p class="empty-cell">Nenhum feedback encontrado com os filtros atuais.</p>';
      return;
    }

    listEl.innerHTML = items
      .map((item) => {
        const catLabel = FEEDBACK_CATEGORY_LABELS[item.category] || item.category;
        const modeLabel = item.contextMode ? MODE_LABELS[item.contextMode] || item.contextMode : null;
        const screenLabel = item.contextScreen === 'post_match' ? 'Fim de partida' : 'Barra superior';
        const metaParts = [
          escapeHtml(catLabel),
          modeLabel ? escapeHtml(modeLabel) : null,
          escapeHtml(screenLabel),
          escapeHtml(formatDate(item.createdAt)),
        ].filter(Boolean);

        return `
          <article class="feedback-admin-item status-${escapeHtml(item.status)}">
            <div class="feedback-admin-top">
              <div class="feedback-admin-author">
                <strong>${escapeHtml(item.playerName || 'Visitante')}</strong>
                ${item.playerEmail ? `<span class="feedback-meta-sep" aria-hidden="true">·</span><span class="feedback-author-email">${escapeHtml(item.playerEmail)}</span>` : ''}
                <span class="feedback-meta-sep" aria-hidden="true">·</span>
                <span class="feedback-stars-inline" title="${item.rating} de 5">${renderStars(item.rating)} (${item.rating}/5)</span>
              </div>
              <div class="feedback-admin-controls">
                <select class="input select-xs" data-fb-status="${item.id}" aria-label="Status do feedback #${item.id}">
                  ${Object.entries(FEEDBACK_STATUS_LABELS)
                    .map(
                      ([val, label]) =>
                        `<option value="${val}" ${item.status === val ? 'selected' : ''}>${escapeHtml(label)}</option>`
                    )
                    .join('')}
                </select>
                <button type="button" class="btn btn-danger btn-xs" data-fb-del="${item.id}">Excluir</button>
              </div>
            </div>
            <p class="feedback-admin-message">${escapeHtml(item.message)}</p>
            <div class="feedback-admin-meta">${metaParts.join(' <span aria-hidden="true">·</span> ')}</div>
          </article>
        `;
      })
      .join('');
  } catch (err) {
    toast(err.message, 'error');
    if (listEl) {
      listEl.innerHTML = '<p class="empty-cell">Erro ao carregar feedbacks.</p>';
    }
  }
}

async function updateFeedbackStatus(id, status) {
  try {
    await api(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    toast(`Status atualizado para "${FEEDBACK_STATUS_LABELS[status] || status}".`, 'success');
    await loadFeedbacks();
  } catch (err) {
    toast(err.message, 'error');
    await loadFeedbacks();
  }
}

async function deleteFeedbackItem(id) {
  if (!window.confirm('Excluir este feedback permanentemente?')) return;
  try {
    await api(`/api/admin/feedback/${id}`, { method: 'DELETE' });
    toast('Feedback excluído.', 'success');
    await loadFeedbacks();
  } catch (err) {
    toast(err.message, 'error');
  }
}

bindEvents();
checkAuth();
