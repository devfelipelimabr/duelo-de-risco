import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createRepository } from './db/repository.js';
import { ABILITIES, MODES } from './game/constants.js';
import { createRoomManager } from './game/RoomManager.js';
import { registerGoogleOAuthRoutes, getPlayerFromRequest } from './auth/googleOAuth.js';
import { registerAdminRoutes } from './admin/adminRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const ROOM_ACTION_TYPES = new Set([
  'start_match',
  'select_loadout',
  'use_ability',
  'submit_answer',
  'decisive_choice',
  'stop_solo',
  'continue_round_result',
  'update_room_categories',
  'leave_room',
]);

function validateUsername(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Nome de usuário inválido.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 20) {
    return { valid: false, error: 'O nome de usuário deve ter entre 2 e 20 caracteres.' };
  }
  return { valid: true, username: trimmed };
}

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function createAppServer({ dbPath, port = 8080, timers, allowTestAuth = false } = {}) {
  const repository = createRepository(dbPath);
  repository.initDb();

  const roomManager = createRoomManager(repository, { timers });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  // Google OAuth 2.0 routes (/auth/google, /auth/google/callback, /api/me, /api/logout)
  registerGoogleOAuthRoutes(app, repository);

  // Admin panel & API (/admin, /api/admin/*) — owner-only (felipelima85@gmail.com)
  registerAdminRoutes(app, { repository, roomManager, publicDir: PUBLIC_DIR });

  // REST API endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/leaderboard', (req, res, next) => {
    try {
      const requested = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 100) : 20;
      res.json(repository.getLeaderboard(limit));
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/leaderboard/solo', (req, res, next) => {
    try {
      const requested = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 100) : 20;
      res.json(repository.getSoloLeaderboard(limit));
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/leaderboard/top-scores', (req, res, next) => {
    try {
      const requested = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 100) : 20;
      res.json(repository.getGlobalTopScores(limit));
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/me/top-scores', (req, res, next) => {
    try {
      const player = getPlayerFromRequest(req, repository);
      if (!player) {
        return res.json([]);
      }
      return res.json(repository.getPlayerTopScores(player.id, 5));
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/categories', (_req, res, next) => {
    try {
      res.json(repository.getCategories());
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/abilities', (_req, res) => {
    res.json(ABILITIES);
  });

  app.get('/api/modes', (_req, res) => {
    res.json(MODES);
  });

  app.get('/api/rooms', (_req, res, next) => {
    try {
      res.json(roomManager.listPublicRooms());
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/players', (req, res, next) => {
    if (!allowTestAuth) {
      return res.status(403).json({ error: 'Login permitido exclusivamente via Google OAuth.' });
    }
    try {
      const check = validateUsername(req.body?.username);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const player = repository.getOrCreatePlayer(check.username);
      return res.json(player);
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/players/:username/stats', (req, res, next) => {
    try {
      const check = validateUsername(req.params.username);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const stats = repository.getPlayerStats(check.username);
      if (!stats || !stats.player) {
        return res.status(404).json({ error: 'Jogador não encontrado.' });
      }
      return res.json(stats);
    } catch (err) {
      return next(err);
    }
  });

  // Public/authenticated user feedback submission with strict validation & sliding-window rate limit
  const VALID_FEEDBACK_CATEGORIES = new Set(['suggestion', 'bug', 'question_issue', 'praise']);
  const VALID_FEEDBACK_MODES = new Set(['duel_1v1', 'elimination', 'themed', 'solo']);
  const VALID_FEEDBACK_SCREENS = new Set(['topbar', 'post_match']);
  const FEEDBACK_RATE_WINDOW_MS = 10 * 60 * 1000;
  const FEEDBACK_RATE_MAX = 5;
  const feedbackRateMap = new Map();

  app.post('/api/feedback', (req, res, next) => {
    try {
      const player = getPlayerFromRequest(req, repository);
      const rateKey = player ? `player:${player.id}` : `ip:${req.ip || 'unknown'}`;
      const now = Date.now();
      const recent = (feedbackRateMap.get(rateKey) || []).filter(
        (ts) => now - ts < FEEDBACK_RATE_WINDOW_MS
      );
      if (recent.length >= FEEDBACK_RATE_MAX) {
        return res.status(429).json({
          error: 'Você enviou vários feedbacks recentemente. Aguarde alguns minutos antes de enviar outro.',
        });
      }

      const rating = Number(req.body?.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Selecione uma avaliação de 1 a 5 estrelas.' });
      }

      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      if (!VALID_FEEDBACK_CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'Tipo de feedback inválido.' });
      }

      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (message.length < 10 || message.length > 1000) {
        return res
          .status(400)
          .json({ error: 'A mensagem deve ter entre 10 e 1.000 caracteres.' });
      }

      const rawMode = typeof req.body?.contextMode === 'string' ? req.body.contextMode.trim() : '';
      const contextMode = VALID_FEEDBACK_MODES.has(rawMode) ? rawMode : null;

      const rawScreen =
        typeof req.body?.contextScreen === 'string' ? req.body.contextScreen.trim() : '';
      const contextScreen = VALID_FEEDBACK_SCREENS.has(rawScreen) ? rawScreen : 'topbar';

      const created = repository.createFeedback({
        playerId: player ? player.id : null,
        playerName: player ? player.username : 'Visitante',
        playerEmail: player ? player.email || null : null,
        rating,
        category,
        message,
        contextMode,
        contextScreen,
      });

      recent.push(now);
      feedbackRateMap.set(rateKey, recent);
      if (feedbackRateMap.size > 500) {
        for (const [key, list] of feedbackRateMap.entries()) {
          if (list.every((ts) => now - ts >= FEEDBACK_RATE_WINDOW_MS)) {
            feedbackRateMap.delete(key);
          }
        }
      }

      return res.status(201).json({
        ok: true,
        feedback: {
          id: created.id,
          rating: created.rating,
          category: created.category,
          status: created.status,
          createdAt: created.createdAt,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Express error handler
  app.use((err, _req, res, _next) => {
    const status = err?.status || 500;
    res.status(status).json({ error: err?.message || 'Erro interno do servidor.' });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    let authedPlayer = null;
    const send = (payload) => sendJson(ws, payload);

    // Authenticate automatically via HttpOnly Google OAuth session cookie
    const sessionPlayer = getPlayerFromRequest(req, repository);
    if (sessionPlayer) {
      authedPlayer = sessionPlayer;
      roomManager.registerConnection(sessionPlayer, send);
      send({ type: 'auth_ok', player: sessionPlayer });
    }

    ws.on('message', (rawData) => {
      let msg;
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        msg = JSON.parse(text);
      } catch {
        send({ type: 'error', message: 'JSON inválido.' });
        return;
      }

      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
        send({ type: 'error', message: 'Mensagem inválida: campo "type" é obrigatório.' });
        return;
      }

      try {
        if (msg.type === 'auth') {
          if (!allowTestAuth) {
            if (authedPlayer) {
              send({ type: 'auth_ok', player: authedPlayer });
            } else {
              send({ type: 'error', message: 'Login permitido exclusivamente via Google OAuth.' });
            }
            return;
          }
          const check = validateUsername(msg.username);
          if (!check.valid) {
            send({ type: 'error', message: check.error });
            return;
          }
          if (authedPlayer) {
            roomManager.unregisterConnection(authedPlayer.id);
          }
          const player = repository.getOrCreatePlayer(check.username);
          authedPlayer = player;
          roomManager.registerConnection(player, send);
          send({ type: 'auth_ok', player });
          return;
        }

        if (!authedPlayer) {
          send({ type: 'error', message: 'Faça login com o Google antes de jogar.' });
          return;
        }

        let result = null;
        switch (msg.type) {
          case 'queue_join':
            result = roomManager.joinQueue(authedPlayer, {
              mode: msg.mode,
              theme: msg.theme,
              excludedCategories: msg.excludedCategories,
              selectedCategories: msg.selectedCategories,
            });
            break;

          case 'queue_leave':
            result = roomManager.leaveQueue(authedPlayer.id);
            break;

          case 'create_room':
            result = roomManager.createRoom(authedPlayer, {
              mode: msg.mode,
              theme: msg.theme,
              totalRounds: msg.totalRounds,
              excludedCategories: msg.excludedCategories,
              selectedCategories: msg.selectedCategories,
            });
            break;

          case 'join_room':
            result = roomManager.joinRoomByCode(authedPlayer, msg.code, {
              excludedCategories: msg.excludedCategories,
              selectedCategories: msg.selectedCategories,
            });
            break;

          case 'add_bot': {
            const targetRoomId = msg.roomId || roomManager.getPlayerRoom(authedPlayer.id)?.id;
            result = roomManager.addBot(targetRoomId);
            break;
          }

          case 'start_solo':
            result = roomManager.startSolo(authedPlayer, {
              theme: msg.theme,
              excludedCategories: msg.excludedCategories,
            });
            break;

          default:
            if (ROOM_ACTION_TYPES.has(msg.type)) {
              const targetRoomId = msg.roomId || roomManager.getPlayerRoom(authedPlayer.id)?.id;
              result = roomManager.handleAction(targetRoomId, authedPlayer.id, msg);
              if (msg.type === 'leave_room' && result?.ok) {
                send({ type: 'left_room', roomId: targetRoomId });
              }
            } else {
              send({ type: 'error', message: `Tipo de mensagem desconhecido: ${msg.type}` });
            }
            break;
        }

        if (result && result.ok === false) {
          send({ type: 'error', message: result.error || 'Ação inválida.' });
        }
      } catch (err) {
        send({ type: 'error', message: err?.message || 'Erro ao processar ação.' });
      }
    });

    ws.on('close', () => {
      if (authedPlayer) {
        try {
          roomManager.unregisterConnection(authedPlayer.id);
        } catch {
          // Ignore cleanup errors on disconnect
        }
        authedPlayer = null;
      }
    });

    ws.on('error', () => {
      // Handled gracefully to avoid crashing the server
    });
  });

  function start() {
    return new Promise((resolve, reject) => {
      const onError = (err) => {
        server.off('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve({
          port: actualPort,
          url: `http://127.0.0.1:${actualPort}`,
          wsUrl: `ws://127.0.0.1:${actualPort}/ws`,
        });
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port);
    });
  }

  async function stop() {
    try {
      roomManager.destroy();
    } catch {
      // Ignore destroy errors
    }

    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // Ignore terminate errors
      }
    }

    await new Promise((resolve) => {
      wss.close(() => resolve());
    });

    await new Promise((resolve) => {
      if (server.listening) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });

    try {
      repository.close();
    } catch {
      // Ignore close errors
    }
  }

  return {
    app,
    server,
    wss,
    repository,
    roomManager,
    start,
    stop,
  };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === __filename;

if (isMain) {
  const port = Number.parseInt(process.env.PORT || '8080', 10);
  const appServer = createAppServer({
    dbPath: process.env.DB_PATH,
    port,
  });

  appServer
    .start()
    .then(({ port: listeningPort }) => {
      console.log(`Duelo de Risco rodando em http://localhost:${listeningPort}`);
    })
    .catch((err) => {
      console.error('Falha ao iniciar servidor:', err);
      process.exit(1);
    });

  const shutdown = () => {
    appServer.stop().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
