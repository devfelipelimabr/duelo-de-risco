import crypto from 'node:crypto';
import { MODES } from './constants.js';
import { MatchRoom } from './MatchRoom.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existingCodes) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

export function createRoomManager(repository, options = {}) {
  const defaultTimers = options.timers || {};
  const connections = new Map(); // playerId -> { player, send }
  const rooms = new Map(); // roomId -> MatchRoom
  const codeToRoomId = new Map(); // code -> roomId
  const playerRoomMap = new Map(); // playerId -> roomId
  const queues = new Map(); // queueKey -> Array<{ player, mode, theme, joinedAt }>

  function safeSend(playerId, payload) {
    const conn = connections.get(playerId);
    if (!conn || typeof conn.send !== 'function') return;
    try {
      conn.send(payload);
    } catch {
      // Ignore send failures on closing sockets
    }
  }

  function broadcastRoomState(room) {
    for (const player of room.players.values()) {
      if (player.isBot) continue;
      safeSend(player.id, {
        type: 'room_state',
        state: room.getStateForPlayer(player.id),
      });
    }
  }

  function broadcastRoomEvent(room, event) {
    for (const player of room.players.values()) {
      if (player.isBot) continue;
      safeSend(player.id, {
        type: 'room_event',
        roomId: room.id,
        event,
      });
    }
  }

  function cleanupPlayerPreviousRoom(playerId) {
    const prevRoomId = playerRoomMap.get(playerId);
    if (!prevRoomId) return;
    const prevRoom = rooms.get(prevRoomId);
    if (!prevRoom) {
      playerRoomMap.delete(playerId);
      return;
    }
    if (prevRoom.phase === 'finished') {
      playerRoomMap.delete(playerId);
    } else if (prevRoom.phase === 'lobby') {
      prevRoom.removePlayer(playerId);
      playerRoomMap.delete(playerId);
      if (prevRoom.players.size === 0 || [...prevRoom.players.values()].every((p) => p.isBot)) {
        prevRoom.destroy();
        rooms.delete(prevRoom.id);
        codeToRoomId.delete(prevRoom.code);
      }
    } else if (prevRoom.mode === 'solo') {
      prevRoom.destroy();
      rooms.delete(prevRoom.id);
      codeToRoomId.delete(prevRoom.code);
      playerRoomMap.delete(playerId);
    }
  }

  function removeFromAllQueues(playerId) {
    for (const [key, list] of queues.entries()) {
      const idx = list.findIndex((entry) => entry.player.id === playerId);
      if (idx !== -1) {
        list.splice(idx, 1);
        if (list.length === 0) {
          queues.delete(key);
        }
      }
    }
  }

  function registerConnection(player, sendFn) {
    connections.set(player.id, { player, send: sendFn });
    const roomId = playerRoomMap.get(player.id);
    if (roomId) {
      const room = rooms.get(roomId);
      if (room && room.players.has(player.id)) {
        room.setPlayerConnected(player.id, true);
        safeSend(player.id, {
          type: 'room_state',
          state: room.getStateForPlayer(player.id),
        });
      }
    }
  }

  function unregisterConnection(playerId) {
    connections.delete(playerId);
    removeFromAllQueues(playerId);
    const roomId = playerRoomMap.get(playerId);
    if (roomId) {
      const room = rooms.get(roomId);
      if (room && room.players.has(playerId)) {
        room.setPlayerConnected(playerId, false);
      }
    }
  }

  function instantiateRoom({
    mode = 'duel_1v1',
    theme = null,
    totalRounds = null,
    hostId = null,
    isPrivate = false,
    isMatchmaking = false,
    timers = {},
  }) {
    const code = generateRoomCode(codeToRoomId);
    const room = new MatchRoom({
      code,
      mode,
      theme,
      totalRounds,
      hostId,
      isPrivate,
      isMatchmaking,
      repository,
      timers: { ...defaultTimers, ...timers },
      onStateChange: broadcastRoomState,
      onEvent: broadcastRoomEvent,
    });
    rooms.set(room.id, room);
    codeToRoomId.set(room.code, room.id);
    return room;
  }

  function createRoom(
    player,
    {
      mode = 'duel_1v1',
      theme = null,
      totalRounds = null,
      excludedCategories = [],
      selectedCategories = null,
      timers = {},
    } = {}
  ) {
    if (!MODES[mode]) {
      return { ok: false, error: `Modo inválido: ${mode}` };
    }
    if (mode === 'duel_1v1' && Array.isArray(selectedCategories) && selectedCategories.length === 0) {
      return { ok: false, error: 'Selecione pelo menos 1 categoria para o Duelo 1v1.' };
    }
    removeFromAllQueues(player.id);
    cleanupPlayerPreviousRoom(player.id);

    const room = instantiateRoom({
      mode,
      theme,
      totalRounds,
      hostId: player.id,
      isMatchmaking: false,
      timers,
    });

    const addRes = room.addPlayer(player, { excludedCategories, selectedCategories });
    if (!addRes.ok) {
      room.destroy();
      rooms.delete(room.id);
      codeToRoomId.delete(room.code);
      return addRes;
    }

    playerRoomMap.set(player.id, room.id);
    return {
      ok: true,
      room,
      roomId: room.id,
      code: room.code,
      state: room.getStateForPlayer(player.id),
    };
  }

  function joinRoomByCode(player, code, { excludedCategories = [], selectedCategories = null } = {}) {
    if (!code || typeof code !== 'string') {
      return { ok: false, error: 'Código de sala inválido.' };
    }
    const normalized = code.trim().toUpperCase();
    const roomId = codeToRoomId.get(normalized);
    if (!roomId) {
      return { ok: false, error: 'Sala não encontrada.' };
    }
    const room = rooms.get(roomId);
    if (!room) {
      codeToRoomId.delete(normalized);
      return { ok: false, error: 'Sala não encontrada.' };
    }

    removeFromAllQueues(player.id);
    if (playerRoomMap.get(player.id) !== room.id) {
      cleanupPlayerPreviousRoom(player.id);
    }

    const addRes = room.addPlayer(player, { excludedCategories, selectedCategories });
    if (!addRes.ok) {
      return addRes;
    }

    playerRoomMap.set(player.id, room.id);
    return {
      ok: true,
      room,
      roomId: room.id,
      code: room.code,
      state: room.getStateForPlayer(player.id),
    };
  }

  function joinQueue(
    player,
    { mode = 'duel_1v1', theme = null, excludedCategories = [], selectedCategories = null } = {}
  ) {
    const modeConfig = MODES[mode];
    if (!modeConfig) {
      return { ok: false, error: `Modo inválido: ${mode}` };
    }
    if (mode === 'duel_1v1' && Array.isArray(selectedCategories) && selectedCategories.length === 0) {
      return { ok: false, error: 'Selecione pelo menos 1 categoria para o Duelo 1v1.' };
    }

    removeFromAllQueues(player.id);
    cleanupPlayerPreviousRoom(player.id);

    const queueKey = `${mode}:${theme || 'any'}`;
    if (!queues.has(queueKey)) {
      queues.set(queueKey, []);
    }
    const queue = queues.get(queueKey);
    queue.push({
      player,
      mode,
      theme: theme || null,
      excludedCategories: Array.isArray(excludedCategories) ? excludedCategories : [],
      selectedCategories: Array.isArray(selectedCategories) ? selectedCategories : null,
      joinedAt: Date.now(),
    });

    if (queue.length >= modeConfig.minPlayers) {
      const matchedEntries = queue.splice(0, modeConfig.minPlayers);
      if (queue.length === 0) {
        queues.delete(queueKey);
      }

      const room = instantiateRoom({
        mode,
        theme: theme || null,
        hostId: matchedEntries[0].player.id,
        isMatchmaking: true,
      });

      for (const entry of matchedEntries) {
        room.addPlayer(entry.player, {
          excludedCategories: entry.excludedCategories,
          selectedCategories: entry.selectedCategories,
        });
        playerRoomMap.set(entry.player.id, room.id);
      }

      for (const entry of matchedEntries) {
        safeSend(entry.player.id, {
          type: 'match_found',
          roomId: room.id,
          code: room.code,
          mode: room.mode,
          theme: room.theme,
          allowedCategories: [...room.allowedCategories],
          excludedCategories: [...room.excludedCategories],
          categoryMatchStrategy: room.categoryMatchStrategy,
        });
      }

      room.startMatch(null);

      return {
        ok: true,
        status: 'matched',
        roomId: room.id,
        code: room.code,
        state: room.getStateForPlayer(player.id),
      };
    }

    safeSend(player.id, {
      type: 'queue_status',
      status: 'queued',
      mode,
      theme: theme || null,
      queueSize: queue.length,
      needed: modeConfig.minPlayers,
    });

    return {
      ok: true,
      status: 'queued',
      mode,
      theme: theme || null,
      queueSize: queue.length,
      needed: modeConfig.minPlayers,
    };
  }

  function leaveQueue(playerId) {
    removeFromAllQueues(playerId);
    safeSend(playerId, { type: 'queue_status', status: 'left' });
    return { ok: true };
  }

  function addBot(roomId) {
    const room = rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Sala não encontrada.' };
    }
    const res = room.addBot();
    if (!res.ok) return res;
    return {
      ok: true,
      bot: {
        id: res.player.id,
        username: res.player.username,
        elo: res.player.elo,
      },
      roomId: room.id,
    };
  }

  function startSolo(player, { totalRounds = null, timers = {} } = {}) {
    removeFromAllQueues(player.id);
    cleanupPlayerPreviousRoom(player.id);

    const room = instantiateRoom({
      mode: 'solo',
      theme: null,
      totalRounds,
      hostId: player.id,
      isPrivate: true,
      timers,
    });

    const addRes = room.addPlayer(player, { excludedCategories: [] });
    if (!addRes.ok) {
      room.destroy();
      rooms.delete(room.id);
      codeToRoomId.delete(room.code);
      return addRes;
    }

    playerRoomMap.set(player.id, room.id);

    const startRes = room.startMatch(player.id);
    if (!startRes.ok) {
      room.destroy();
      rooms.delete(room.id);
      codeToRoomId.delete(room.code);
      playerRoomMap.delete(player.id);
      return startRes;
    }

    return {
      ok: true,
      roomId: room.id,
      code: room.code,
      state: room.getStateForPlayer(player.id),
    };
  }

  function handleAction(roomId, playerId, action) {
    if (!action || typeof action !== 'object') {
      return { ok: false, error: 'Ação inválida.' };
    }
    const room = rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Sala não encontrada.' };
    }

    switch (action.type) {
      case 'start_match':
        return room.startMatch(playerId);
      case 'select_loadout':
        return room.selectLoadout(playerId, action.abilities);
      case 'use_ability':
        return room.useAbility(playerId, {
          abilityId: action.abilityId ?? action.ability,
          targetId: action.targetId,
        });
      case 'submit_answer':
        return room.submitAnswer(playerId, action.optionIndex);
      case 'decisive_choice':
        return room.submitDecisiveChoice(playerId, action.choice ?? action.decision);
      case 'stop_solo':
        return room.stopSolo(playerId);
      case 'continue_round_result':
        return room.acknowledgeRoundResult(playerId);
      case 'update_room_categories':
        return room.updateAllowedCategories(
          playerId,
          action.selectedCategories ?? action.categories
        );
      case 'leave_room': {
        const res = room.removePlayer(playerId);
        if (playerRoomMap.get(playerId) === roomId) {
          playerRoomMap.delete(playerId);
        }
        const noConnectedHumans = [...room.players.values()].every((p) => p.isBot || !p.connected);
        if (room.mode === 'solo' || noConnectedHumans) {
          room.destroy();
          rooms.delete(room.id);
          codeToRoomId.delete(room.code);
        }
        return res;
      }
      default:
        return { ok: false, error: `Tipo de ação desconhecido: ${action.type}` };
    }
  }

  function listPublicRooms() {
    const list = [];
    for (const room of rooms.values()) {
      if (room.phase !== 'lobby' || room.isPrivate) continue;
      const host = room.hostId !== null ? room.players.get(room.hostId) : null;
      list.push({
        roomId: room.id,
        code: room.code,
        mode: room.mode,
        modeName: room.modeConfig.name,
        theme: room.theme,
        allowedCategories: [...room.allowedCategories],
        excludedCategories: [...room.excludedCategories],
        playerCount: room.players.size,
        minPlayers: room.modeConfig.minPlayers,
        maxPlayers: room.modeConfig.maxPlayers,
        hostUsername: host ? host.username : null,
      });
    }
    return list;
  }

  function getRoom(roomId) {
    return rooms.get(roomId) || null;
  }

  function getRoomByCode(code) {
    if (!code) return null;
    const roomId = codeToRoomId.get(String(code).trim().toUpperCase());
    return roomId ? rooms.get(roomId) || null : null;
  }

  function getPlayerRoom(playerId) {
    const roomId = playerRoomMap.get(playerId);
    return roomId ? rooms.get(roomId) || null : null;
  }

  function getLiveStats() {
    let queuedPlayersCount = 0;
    for (const list of queues.values()) {
      queuedPlayersCount += list.length;
    }
    return {
      onlinePlayers: connections.size,
      activeRoomsCount: rooms.size,
      queuedPlayersCount,
    };
  }

  function listAllRoomsAdmin() {
    const list = [];
    for (const room of rooms.values()) {
      const players = [...room.players.values()].map((p) => ({
        id: p.id,
        username: p.username,
        isBot: Boolean(p.isBot),
        connected: Boolean(p.connected),
        score: p.score ?? 0,
        eliminated: Boolean(p.eliminated),
      }));
      list.push({
        roomId: room.id,
        code: room.code,
        mode: room.mode,
        modeName: room.modeConfig.name,
        theme: room.theme,
        phase: room.phase,
        currentRound: room.currentRound,
        totalRounds: room.totalRounds,
        isPrivate: Boolean(room.isPrivate),
        playerCount: room.players.size,
        maxPlayers: room.modeConfig.maxPlayers,
        createdAt: room.createdAt,
        players,
      });
    }
    list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    return list;
  }

  function forceCloseRoom(roomId) {
    const room = rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Sala não encontrada.' };
    }
    const humanIds = [];
    for (const p of room.players.values()) {
      if (!p.isBot) {
        humanIds.push(p.id);
      }
      if (playerRoomMap.get(p.id) === room.id) {
        playerRoomMap.delete(p.id);
      }
    }
    room.destroy();
    rooms.delete(room.id);
    codeToRoomId.delete(room.code);

    for (const pid of humanIds) {
      safeSend(pid, { type: 'left_room', roomId: room.id });
      safeSend(pid, {
        type: 'error',
        message: 'Esta sala foi encerrada pelo administrador.',
      });
    }

    return { ok: true, roomId: room.id, code: room.code };
  }

  function destroy() {
    for (const room of rooms.values()) {
      room.destroy();
    }
    rooms.clear();
    codeToRoomId.clear();
    playerRoomMap.clear();
    queues.clear();
    connections.clear();
  }

  return {
    registerConnection,
    unregisterConnection,
    joinQueue,
    leaveQueue,
    createRoom,
    startSolo,
    joinRoomByCode,
    addBot,
    handleAction,
    listPublicRooms,
    getLiveStats,
    listAllRoomsAdmin,
    forceCloseRoom,
    getRoom,
    getRoomByCode,
    getPlayerRoom,
    destroy,
  };
}
