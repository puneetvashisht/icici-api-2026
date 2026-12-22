'use strict';

const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { BankingService } = require('../banking-service');

const DEMO_BASIC_USER = process.env.DEMO_BASIC_USER || 'icici_dev';
const DEMO_BASIC_PASS = process.env.DEMO_BASIC_PASS || 'openbanking123';

function verifyBasicAuth(req) {
  const header = req.get('Authorization') || '';
  if (!header.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const sepIndex = decoded.indexOf(':');
  if (sepIndex === -1) return false;
  const user = decoded.slice(0, sepIndex);
  const pass = decoded.slice(sepIndex + 1);
  return user === DEMO_BASIC_USER && pass === DEMO_BASIC_PASS;
}

/**
 * Creates the Express application without binding to a port.
 * Keeping createApp() separate from server.listen() makes HTTP testing clean and fast.
 */
function createApp({ bankingService = new BankingService(), featureFlags = { instantAuditTag: true } } = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: '*',
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Correlation-ID']
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Attach correlation ID to every request/response
  app.use((req, res, next) => {
    req.correlationId = req.get('X-Correlation-ID') || crypto.randomUUID();
    res.setHeader('X-Correlation-ID', req.correlationId);
    next();
  });

  // Liveness & Readiness Probes (Module 8 Kubernetes / Cloud best practices)
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'UP',
      service: 'icici-basic-banking-api',
      framework: 'Express',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      correlationId: req.correlationId
    });
  });

  app.get('/api/health/ready', (req, res) => {
    res.json({ ready: true, accountStoreCount: bankingService.listAccounts().length });
  });

  // Basic Authentication Demo (Module 5)
  app.get('/api/auth-check', (req, res) => {
    if (!verifyBasicAuth(req)) {
      res.setHeader('WWW-Authenticate', 'Basic realm="ICICI Training API"');
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Valid Basic Authentication credentials required.',
        correlationId: req.correlationId
      });
    }
    return res.json({
      authenticated: true,
      principal: DEMO_BASIC_USER,
      scheme: 'Basic (Demo only — always enforce TLS in production)',
      correlationId: req.correlationId
    });
  });

  app.get('/api/accounts', (req, res) => {
    const accounts = bankingService.listAccounts();
    res.json({ count: accounts.length, accounts, correlationId: req.correlationId });
  });

  app.get('/api/accounts/:id', (req, res) => {
    const account = bankingService.getAccount(req.params.id);
    if (!account) {
      return res.status(404).json({
        code: 'ACCOUNT_NOT_FOUND',
        message: `Account ${req.params.id} not found.`,
        correlationId: req.correlationId
      });
    }
    return res.json({ account, correlationId: req.correlationId });
  });

  app.post('/api/accounts', (req, res, next) => {
    try {
      const created = bankingService.createAccount(req.body || {});
      return res.status(201).json({ account: created, correlationId: req.correlationId });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/transfers', (req, res) => {
    const transfers = bankingService.listTransfers();
    res.json({ count: transfers.length, transfers, correlationId: req.correlationId });
  });

  app.post('/api/transfers', (req, res, next) => {
    try {
      const idempotencyKey = req.get('Idempotency-Key') || null;
      const result = bankingService.transferFunds(req.body || {}, idempotencyKey);
      const responseBody = { ...result, correlationId: req.correlationId };
      if (featureFlags.instantAuditTag) {
        responseBody.auditChannel = 'EXPRESS-API-V1';
      }
      return res.status(result.idempotentReplay ? 200 : 201).json(responseBody);
    } catch (err) {
      return next(err);
    }
  });

  // 404 Catch-all
  app.use((req, res) => {
    res.status(404).json({
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
      correlationId: req.correlationId
    });
  });

  // Centralized Express Error Middleware (handles malformed JSON + Domain Errors)
  app.use((err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
        correlationId: req.correlationId
      });
    }
    const status = err.status || 500;
    return res.status(status).json({
      code: err.code || 'INTERNAL_ERROR',
      message: status === 500 ? 'Unexpected internal server error' : err.message,
      correlationId: req.correlationId
    });
  });

  return app;
}

module.exports = { createApp, DEMO_BASIC_USER, DEMO_BASIC_PASS };
