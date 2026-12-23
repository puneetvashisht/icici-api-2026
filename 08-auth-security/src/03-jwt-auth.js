'use strict';

const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

/**
 * Adapted from rest-api-dec-2026/day-2/03-jwt-authentication
 * Demonstrates:
 * - Short-lived Access JWT (Bearer token)
 * - HttpOnly Refresh Token Cookie with Rotation & Reuse Detection
 */
function createJwtAuthRouter({
  accessSecret = 'demo-access-secret-change-in-prod',
  refreshSecret = 'demo-refresh-secret-change-in-prod',
  issuer = 'icici-auth-service'
} = {}) {
  const router = express.Router();

  // familyId -> Set of valid (unconsumed) refresh token jtis; consumed -> Set of already-rotated jtis
  const activeFamilyTokens = new Map();
  const consumedJtis = new Set();

  const users = new Map([
    ['aarav', { id: 'user-aarav', username: 'aarav', password: 'password123', role: 'customer' }],
    ['admin', { id: 'user-admin', username: 'admin', password: 'admin123', role: 'admin' }]
  ]);

  function issueTokenPair(user, familyId = crypto.randomUUID()) {
    const accessToken = jwt.sign(
      { sub: user.id, username: user.username, role: user.role },
      accessSecret,
      { issuer, expiresIn: '15m' }
    );
    const jti = crypto.randomUUID();
    const refreshToken = jwt.sign(
      { sub: user.id, familyId, jti },
      refreshSecret,
      { issuer, expiresIn: '7d' }
    );
    activeFamilyTokens.set(familyId, jti);
    return { accessToken, refreshToken };
  }

  router.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    const user = users.get(username);
    if (!user || user.password !== password) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
    }
    const { accessToken, refreshToken } = issueTokenPair(user);
    res.cookie('refresh_token', refreshToken, { httpOnly: true, sameSite: 'strict', path: '/auth/jwt' });
    return res.json({ accessToken, tokenType: 'Bearer', expiresIn: 900 });
  });

  // Refresh Token Rotation + Reuse Detection
  router.post('/refresh', (req, res) => {
    const token = req.cookies?.refresh_token || req.body?.refreshToken;
    if (!token) return res.status(401).json({ code: 'MISSING_REFRESH_TOKEN' });

    let payload;
    try {
      payload = jwt.verify(token, refreshSecret, { issuer });
    } catch {
      return res.status(403).json({ code: 'INVALID_REFRESH_TOKEN' });
    }

    // Reuse detection: if an already-rotated jti is replayed, revoke the entire token family!
    if (consumedJtis.has(payload.jti)) {
      activeFamilyTokens.delete(payload.familyId);
      return res.status(403).json({
        code: 'REFRESH_TOKEN_REUSE_DETECTED',
        message: 'Stolen token replay detected; entire session family revoked.'
      });
    }

    if (activeFamilyTokens.get(payload.familyId) !== payload.jti) {
      return res.status(403).json({ code: 'SESSION_REVOKED' });
    }

    consumedJtis.add(payload.jti);
    const user = Array.from(users.values()).find((u) => u.id === payload.sub);
    const rotated = issueTokenPair(user, payload.familyId);
    res.cookie('refresh_token', rotated.refreshToken, { httpOnly: true, sameSite: 'strict', path: '/auth/jwt' });
    return res.json({ accessToken: rotated.accessToken, rotated: true });
  });

  function verifyJwt(req, res, next) {
    const [scheme, token] = (req.get('Authorization') || '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ code: 'MISSING_BEARER_TOKEN' });
    }
    try {
      req.user = jwt.verify(token, accessSecret, { issuer });
      return next();
    } catch (err) {
      return res.status(err.name === 'TokenExpiredError' ? 401 : 403).json({ code: 'INVALID_TOKEN', message: err.message });
    }
  }

  router.get('/me', verifyJwt, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}

module.exports = { createJwtAuthRouter };
