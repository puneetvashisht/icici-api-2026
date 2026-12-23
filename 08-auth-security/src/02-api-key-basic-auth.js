'use strict';

const crypto = require('node:crypto');
const express = require('express');

/**
 * Adapted from rest-api-dec-2026/day-2/02-api-key-auth
 * Demonstrates:
 * - Basic Auth (Base64 decoding over HTTPS)
 * - API Key generation, SHA-256 hashed storage, crypto.timingSafeEqual(), scope checks & revocation
 */
function sha256Hex(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function createApiKeyAndBasicAuthRouter() {
  const router = express.Router();

  const keyRecords = [];
  function issueKey(clientName, scopes) {
    const rawKey = `icici_live_${crypto.randomBytes(24).toString('hex')}`;
    const record = {
      keyId: `key_${crypto.randomBytes(4).toString('hex')}`,
      clientName,
      scopes,
      keyHashHex: sha256Hex(rawKey),
      revoked: false
    };
    keyRecords.push(record);
    return { rawKey, record };
  }

  // Seed one partner API key for immediate testing
  const seeded = issueKey('Razorpay-Partner-Dev', ['accounts:read']);

  function findKeyTimingSafe(rawKey) {
    const candidateBuf = Buffer.from(sha256Hex(rawKey), 'hex');
    for (const rec of keyRecords) {
      const storedBuf = Buffer.from(rec.keyHashHex, 'hex');
      if (candidateBuf.length === storedBuf.length && crypto.timingSafeEqual(candidateBuf, storedBuf)) {
        return rec;
      }
    }
    return null;
  }

  // 1. Basic Authentication endpoint
  router.get('/basic/profile', (req, res) => {
    const header = req.get('Authorization') || '';
    if (!header.startsWith('Basic ')) {
      res.setHeader('WWW-Authenticate', 'Basic realm="ICICI Partner Portal"');
      return res.status(401).json({ code: 'MISSING_BASIC_AUTH' });
    }
    const [user, pass] = Buffer.from(header.slice(6), 'base64').toString('utf8').split(':');
    if (user !== 'partner_admin' || pass !== 'secret123') {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
    }
    return res.json({ authenticated: true, scheme: 'Basic', principal: user });
  });

  // 2. API Key middleware (rejects query string keys)
  function requireApiKey(req, res, next) {
    if (req.query.apiKey || req.query.api_key) {
      return res.status(400).json({
        code: 'INSECURE_KEY_TRANSPORT',
        message: 'Pass API keys in X-API-Key header, never in URL query strings.'
      });
    }
    const rawKey = req.get('X-API-Key');
    if (!rawKey) return res.status(401).json({ code: 'MISSING_API_KEY' });

    const rec = findKeyTimingSafe(rawKey);
    if (!rec || rec.revoked) {
      return res.status(403).json({ code: 'INVALID_OR_REVOKED_KEY' });
    }
    req.apiClient = rec;
    return next();
  }

  function requireScope(scope) {
    return (req, res, next) => {
      if (!req.apiClient?.scopes.includes(scope)) {
        return res.status(403).json({ code: 'INSUFFICIENT_SCOPE', required: scope });
      }
      return next();
    };
  }

  router.post('/keys', (req, res) => {
    const { clientName = 'PartnerApp', scopes = ['accounts:read'] } = req.body || {};
    const { rawKey, record } = issueKey(clientName, scopes);
    res.status(201).json({
      warning: 'Store rawKey safely — it is never persisted in plaintext.',
      keyId: record.keyId,
      rawKey,
      scopes: record.scopes
    });
  });

  router.post('/keys/:keyId/revoke', (req, res) => {
    const rec = keyRecords.find((k) => k.keyId === req.params.keyId);
    if (!rec) return res.status(404).json({ code: 'NOT_FOUND' });
    rec.revoked = true;
    return res.json({ keyId: rec.keyId, revoked: true });
  });

  router.get('/partner/accounts', requireApiKey, requireScope('accounts:read'), (req, res) => {
    res.json({ client: req.apiClient.clientName, accounts: ['ACC-1001', 'ACC-1002'] });
  });

  router.post('/partner/payments', requireApiKey, requireScope('payments:write'), (req, res) => {
    res.status(201).json({ client: req.apiClient.clientName, status: 'INITIATED' });
  });

  return { router, seededRawKey: seeded.rawKey };
}

module.exports = { createApiKeyAndBasicAuthRouter };
