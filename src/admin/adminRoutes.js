import express from 'express';
import path from 'node:path';
import { requireAdmin, OWNER_EMAIL } from '../auth/googleOAuth.js';

function validateQuestionPayload(body) {
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const explanation = typeof body?.explanation === 'string' ? body.explanation.trim() : '';
  const difficulty = Number(body?.difficulty);
  const correctIndex = Number(body?.correctIndex);
  const rawOptions = Array.isArray(body?.options) ? body.options : [];
  const options = rawOptions.map((o) => (typeof o === 'string' ? o.trim() : ''));

  if (category.length < 2 || category.length > 60) {
    return { valid: false, error: 'Categoria deve ter entre 2 e 60 caracteres.' };
  }
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
    return { valid: false, error: 'Dificuldade deve ser um inteiro entre 1 e 5.' };
  }
  if (prompt.length < 8 || prompt.length > 500) {
    return { valid: false, error: 'Enunciado deve ter entre 8 e 500 caracteres.' };
  }
  if (options.length !== 4 || options.some((o) => o.length < 1 || o.length > 200)) {
    return { valid: false, error: 'Forneça exatamente 4 alternativas válidas.' };
  }
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    return { valid: false, error: 'Índice da alternativa correta deve estar entre 0 e 3.' };
  }
  if (explanation.length < 4 || explanation.length > 600) {
    return { valid: false, error: 'Explicação deve ter entre 4 e 600 caracteres.' };
  }

  return {
    valid: true,
    data: { category, difficulty, prompt, options, correctIndex, explanation },
  };
}

function isUniqueConstraintError(err) {
  const msg = String(err?.message || '');
  return msg.includes('UNIQUE constraint failed') || err?.errcode === 2067;
}

export function registerAdminRoutes(app, { repository, roomManager, publicDir }) {
  // Admin SPA page
  app.get('/admin', (_req, res) => {
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  const router = express.Router();
  router.use(requireAdmin(repository));

  // 1. Overview & KPIs
  router.get('/overview', (req, res, next) => {
    try {
      const dbOverview = repository.getAdminOverview();
      const liveStats = roomManager.getLiveStats();
      res.json({
        ownerEmail: OWNER_EMAIL,
        admin: {
          id: req.adminPlayer.id,
          username: req.adminPlayer.username,
          email: req.adminPlayer.email,
          avatar_url: req.adminPlayer.avatar_url,
        },
        ...dbOverview,
        ...liveStats,
      });
    } catch (err) {
      next(err);
    }
  });

  // 2. Questions CRUD
  router.get('/questions', (req, res, next) => {
    try {
      const result = repository.listQuestionsAdmin({
        q: req.query.q || '',
        category: req.query.category || '',
        difficulty: req.query.difficulty ? Number(req.query.difficulty) : null,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 25,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/questions', (req, res, next) => {
    try {
      const check = validateQuestionPayload(req.body);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const created = repository.createQuestion(check.data);
      return res.status(201).json(created);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({ error: 'Já existe uma pergunta com esse enunciado.' });
      }
      return next(err);
    }
  });

  router.put('/questions/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de pergunta inválido.' });
      }
      const check = validateQuestionPayload(req.body);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const updated = repository.updateQuestion(id, check.data);
      if (!updated) {
        return res.status(404).json({ error: 'Pergunta não encontrada.' });
      }
      return res.json(updated);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({ error: 'Já existe outra pergunta com esse enunciado.' });
      }
      return next(err);
    }
  });

  router.delete('/questions/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de pergunta inválido.' });
      }
      const result = repository.deleteQuestion(id);
      if (!result.deleted) {
        if (result.reason === 'not_found') {
          return res.status(404).json({ error: 'Pergunta não encontrada.' });
        }
        if (result.reason === 'in_use') {
          return res.status(409).json({
            error: `Esta pergunta já foi usada em ${result.matchRoundsCount} rodada(s) registradas e não pode ser removida.`,
          });
        }
      }
      return res.json({ ok: true, id });
    } catch (err) {
      return next(err);
    }
  });

  // 3. Players Management
  router.get('/players', (req, res, next) => {
    try {
      const result = repository.listPlayersAdmin({
        q: req.query.q || '',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 25,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/players/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de jogador inválido.' });
      }

      const updates = {};
      if (req.body?.username !== undefined) {
        const clean = String(req.body.username).trim();
        if (clean.length < 2 || clean.length > 20) {
          return res.status(400).json({ error: 'Nome de usuário deve ter entre 2 e 20 caracteres.' });
        }
        updates.username = clean;
      }

      for (const field of ['elo', 'wins', 'losses', 'total_points']) {
        if (req.body?.[field] !== undefined) {
          const num = Number(req.body[field]);
          if (!Number.isFinite(num) || num < 0) {
            return res.status(400).json({ error: `Campo "${field}" deve ser um número >= 0.` });
          }
          updates[field] = num;
        }
      }

      const updated = repository.updatePlayerAdmin(id, updates);
      if (!updated) {
        return res.status(404).json({ error: 'Jogador não encontrado.' });
      }
      return res.json(updated);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return res.status(409).json({ error: 'Esse nome de usuário já está em uso.' });
      }
      return next(err);
    }
  });

  router.post('/players/:id/reset-stats', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de jogador inválido.' });
      }
      const updated = repository.resetPlayerStats(id);
      if (!updated) {
        return res.status(404).json({ error: 'Jogador não encontrado.' });
      }
      return res.json(updated);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/players/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de jogador inválido.' });
      }
      if (id === req.adminPlayer.id) {
        return res.status(400).json({ error: 'Você não pode excluir a própria conta de administrador.' });
      }
      const deleted = repository.deletePlayerAdmin(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Jogador não encontrado.' });
      }
      return res.json({ ok: true, id });
    } catch (err) {
      return next(err);
    }
  });

  // 4. Live Rooms Management
  router.get('/rooms', (_req, res, next) => {
    try {
      res.json({
        liveStats: roomManager.getLiveStats(),
        rooms: roomManager.listAllRoomsAdmin(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/rooms/:roomId', (req, res, next) => {
    try {
      const result = roomManager.forceCloseRoom(req.params.roomId);
      if (!result.ok) {
        return res.status(404).json({ error: result.error });
      }
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // 5. Match History
  router.get('/matches', (req, res, next) => {
    try {
      const result = repository.listMatchesAdmin({
        mode: req.query.mode || '',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // 6. User Feedbacks Triage
  const VALID_FEEDBACK_STATUSES = new Set(['new', 'in_review', 'resolved', 'archived']);
  const VALID_FEEDBACK_CATEGORIES = new Set(['suggestion', 'bug', 'question_issue', 'praise']);

  router.get('/feedback', (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const result = repository.listFeedbacksAdmin({
        q: typeof req.query.q === 'string' ? req.query.q : '',
        status: VALID_FEEDBACK_STATUSES.has(status) ? status : '',
        category: VALID_FEEDBACK_CATEGORIES.has(category) ? category : '',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/feedback/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de feedback inválido.' });
      }
      const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
      if (!VALID_FEEDBACK_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Status de feedback inválido.' });
      }
      const updated = repository.updateFeedbackStatus(id, status);
      if (!updated) {
        return res.status(404).json({ error: 'Feedback não encontrado.' });
      }
      return res.json(updated);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/feedback/:id', (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de feedback inválido.' });
      }
      const deleted = repository.deleteFeedback(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Feedback não encontrado.' });
      }
      return res.json({ ok: true, id });
    } catch (err) {
      return next(err);
    }
  });

  app.use('/api/admin', router);
}
