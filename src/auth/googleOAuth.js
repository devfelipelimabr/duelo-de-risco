import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'ddr_session';
export const OWNER_EMAIL = 'felipelima85@gmail.com';
const OAUTH_STATE_COOKIE_NAME = 'ddr_oauth_state';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function getAdminEmails() {
  const emails = new Set([OWNER_EMAIL.toLowerCase()]);
  const extra = process.env.ADMIN_EMAILS || '';
  for (const part of extra.split(',')) {
    const clean = part.trim().toLowerCase();
    if (clean) emails.add(clean);
  }
  return emails;
}

export function isAdminPlayer(player) {
  if (!player || typeof player.email !== 'string') return false;
  const email = player.email.trim().toLowerCase();
  if (!email) return false;
  return getAdminEmails().has(email);
}

export function parseCookies(cookieHeader = '') {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function serializeCookie(name, value, { maxAge, httpOnly = true, secure = false, sameSite = 'Lax', path = '/' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.floor(maxAge)}`);
  return parts.join('; ');
}

export function getPublicOrigin(req) {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/+$/, '');
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = typeof forwardedProto === 'string'
    ? forwardedProto.split(',')[0].trim()
    : (req.socket?.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:8080';
  return `${proto}://${host}`;
}

export function isSecureRequest(req) {
  return getPublicOrigin(req).startsWith('https://');
}

export function getGoogleOAuthConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function registerGoogleOAuthRoutes(app, repository) {
  app.get('/auth/google', (req, res) => {
    const { clientId, configured } = getGoogleOAuthConfig();
    if (!configured) {
      return res.redirect('/?auth_error=oauth_not_configured');
    }

    const state = crypto.randomBytes(24).toString('hex');
    const origin = getPublicOrigin(req);
    const redirectUri = `${origin}/auth/google/callback`;
    const secure = isSecureRequest(req);

    res.setHeader(
      'Set-Cookie',
      serializeCookie(OAUTH_STATE_COOKIE_NAME, state, {
        maxAge: 600,
        httpOnly: true,
        secure,
        sameSite: 'Lax',
      })
    );

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });

    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/auth/google/callback', async (req, res) => {
    const { clientId, clientSecret, configured } = getGoogleOAuthConfig();
    if (!configured) {
      return res.redirect('/?auth_error=oauth_not_configured');
    }

    const { code, state, error } = req.query;
    if (error || !code || !state) {
      return res.redirect('/?auth_error=access_denied');
    }

    const cookies = parseCookies(req.headers.cookie);
    const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];
    if (!expectedState || expectedState !== state) {
      return res.redirect('/?auth_error=invalid_state');
    }

    const origin = getPublicOrigin(req);
    const redirectUri = `${origin}/auth/google/callback`;
    const secure = isSecureRequest(req);

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenRes.ok) {
        return res.redirect('/?auth_error=token_exchange_failed');
      }

      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        return res.redirect('/?auth_error=missing_token');
      }

      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!userInfoRes.ok) {
        return res.redirect('/?auth_error=userinfo_failed');
      }

      const profile = await userInfoRes.json();
      if (!profile.sub) {
        return res.redirect('/?auth_error=invalid_profile');
      }

      const player = repository.upsertGooglePlayer({
        googleId: String(profile.sub),
        email: profile.email ? String(profile.email) : null,
        name: profile.name || profile.given_name || (profile.email ? profile.email.split('@')[0] : 'Jogador'),
        avatarUrl: profile.picture ? String(profile.picture) : null,
      });

      const sessionToken = repository.createSession(player.id, SESSION_TTL_MS);

      res.setHeader('Set-Cookie', [
        serializeCookie(OAUTH_STATE_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure }),
        serializeCookie(SESSION_COOKIE_NAME, sessionToken, {
          maxAge: SESSION_TTL_MS / 1000,
          httpOnly: true,
          secure,
          sameSite: 'Lax',
        }),
      ]);

      return res.redirect('/');
    } catch {
      return res.redirect('/?auth_error=oauth_error');
    }
  });

  app.get('/api/me', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    const player = token ? repository.getSessionPlayer(token) : null;
    const { configured } = getGoogleOAuthConfig();

    if (!player) {
      return res.json({
        authenticated: false,
        oauthConfigured: configured,
        isAdmin: false,
        player: null,
      });
    }

    return res.json({
      authenticated: true,
      oauthConfigured: configured,
      isAdmin: isAdminPlayer(player),
      player,
    });
  });

  app.post('/api/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (token) {
      repository.deleteSession(token);
    }
    const secure = isSecureRequest(req);
    res.setHeader(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure })
    );
    return res.json({ ok: true });
  });
}

export function getPlayerFromRequest(req, repository) {
  const cookies = parseCookies(req?.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return repository.getSessionPlayer(token);
}

export function requireAdmin(repository) {
  return (req, res, next) => {
    const player = getPlayerFromRequest(req, repository);
    if (!player) {
      return res.status(401).json({ error: 'Autenticação necessária para acessar o painel administrativo.' });
    }
    if (!isAdminPlayer(player)) {
      return res.status(403).json({ error: 'Acesso restrito ao administrador (owner).' });
    }
    req.adminPlayer = player;
    return next();
  };
}
