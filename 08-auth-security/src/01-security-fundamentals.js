'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

/**
 * Adapted from rest-api-dec-2026/day-2/01-api-security-fundamentals
 * Demonstrates: AuthN vs AuthZ (401 vs 403), BOLA/IDOR prevention,
 * Mass Assignment protection, RBAC, and Rate Limiting.
 */
function createSecurityFundamentalsRouter({ rateLimitMax = 60 } = {}) {
  const router = express.Router();

  const accounts = [
    { id: 101, ownerId: 'user-aarav', holder: 'Aarav', balance: 50000, internalRiskScore: 12, nickname: 'Salary' },
    { id: 102, ownerId: 'user-priya', holder: 'Priya', balance: 120000, internalRiskScore: 5, nickname: 'Savings' }
  ];

  const demoUsers = {
    'aarav-token': { id: 'user-aarav', name: 'Aarav', role: 'customer' },
    'priya-token': { id: 'user-priya', name: 'Priya', role: 'customer' },
    'admin-token': { id: 'user-admin', name: 'Compliance Officer', role: 'admin' }
  };

  // In-memory sliding rate limiter
  const hits = new Map();
  router.use((req, res, next) => {
    const key = req.ip || 'local';
    const now = Date.now();
    const record = hits.get(key) || { count: 0, resetAt: now + 60_000 };
    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + 60_000;
    }
    record.count += 1;
    hits.set(key, record);
    if (record.count > rateLimitMax) {
      return res.status(429).json({ code: 'RATE_LIMITED', message: 'Too many requests' });
    }
    return next();
  });

  function authenticate(req, res, next) {
    const token = req.get('X-Demo-Credential');
    if (!token || !demoUsers[token]) {
      return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Valid X-Demo-Credential header required' });
    }
    req.user = demoUsers[token];
    return next();
  }

  function requireRole(...roles) {
    return (req, res, next) => {
      if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ code: 'FORBIDDEN', message: `Requires role: ${roles.join(', ')}` });
      }
      return next();
    };
  }

  function toPublicDto(acc) {
    // Prevents Excessive Data Exposure (OWASP API3): strips internalRiskScore
    return { id: acc.id, ownerId: acc.ownerId, holder: acc.holder, balance: acc.balance, nickname: acc.nickname };
  }

  // Mitigates BOLA/IDOR (OWASP API1): enforces ownerId === req.user.id unless admin
  router.get('/accounts/:id', authenticate, (req, res) => {
    const acc = accounts.find((a) => a.id === Number(req.params.id));
    if (!acc) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found' });
    if (req.user.role !== 'admin' && acc.ownerId !== req.user.id) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'BOLA blocked: you do not own this account' });
    }
    return res.json({ data: toPublicDto(acc) });
  });

  // Mitigates Mass Assignment (OWASP API3): allowlists ONLY `nickname`, ignores `balance`/`role`
  router.patch('/accounts/:id', authenticate, (req, res) => {
    const acc = accounts.find((a) => a.id === Number(req.params.id));
    if (!acc) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found' });
    if (req.user.role !== 'admin' && acc.ownerId !== req.user.id) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'Ownership required' });
    }
    if (typeof req.body?.nickname === 'string') {
      acc.nickname = req.body.nickname.slice(0, 40);
    }
    return res.json({ data: toPublicDto(acc) });
  });

  // RBAC endpoint: Admin only
  router.get('/admin/audit', authenticate, requireRole('admin'), (req, res) => {
    res.json({ totalAccounts: accounts.length, auditedBy: req.user.name });
  });

  return router;
}

function wrapWithSecurityHeaders(router) {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: ['http://localhost:3000'] }));
  app.use(express.json({ limit: '16kb' }));
  app.use(router);
  return app;
}

module.exports = { createSecurityFundamentalsRouter, wrapWithSecurityHeaders };
