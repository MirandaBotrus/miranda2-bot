import crypto from 'crypto';
import { config } from './config.js';
import { getData } from './storage.js';

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function createToken(payload, expiresInDays = 7) {
  const header = base64url(
    JSON.stringify({
      alg: 'HS256',
      typ: 'JWT'
    })
  );

  const body = base64url(
    JSON.stringify({
      ...payload,
      iat: Date.now(),
      exp: Date.now() + expiresInDays * 24 * 60 * 60 * 1000
    })
  );

  const signature = crypto
    .createHmac('sha256', config.tokenSecret)
    .update(`${header}.${body}`)
    .digest('base64url');

  return `${header}.${body}.${signature}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, signature] = parts;

  const expected = crypto
    .createHmac('sha256', config.tokenSecret)
    .update(`${header}.${body}`)
    .digest('base64url');

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    );

    if (payload.exp && payload.exp < Date.now()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  const payload = verifyToken(token);

  if (!payload) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }

  req.auth = payload;
  next();
}

export function ownerRequired(req, res, next) {
  authRequired(req, res, () => {
    if (req.auth.role !== 'owner') {
      return res
        .status(403)
        .json({ error: 'Доступ только для создателя' });
    }

    next();
  });
}

export function friendRequired(req, res, next) {
  authRequired(req, res, () => {
    if (req.auth.role !== 'friend') {
      return res
        .status(403)
        .json({ error: 'Доступ только для друга' });
    }

    const data = getData();

    const link = data.links.find(
      (item) =>
        item.id === req.auth.linkId &&
        item.friendId === req.auth.friendId
    );

    if (!link || !link.active) {
      return res
        .status(403)
        .json({ error: 'Ссылка доступа отключена' });
    }

    const friend = data.friends.find((item) => item.id === link.friendId);

    if (!friend) {
      return res.status(403).json({ error: 'Профиль друга не найден' });
    }

    req.link = link;
    req.friend = friend;

    next();
  });
}