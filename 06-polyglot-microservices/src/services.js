'use strict';

const express = require('express');

/**
 * Helper to fetch remote configuration from Spring Cloud Config Server (or compatible endpoint)
 * and register this Express microservice in Discovery.
 */
async function fetchCloudConfig(infraUrl, appName, profile = 'default') {
  const res = await fetch(`${infraUrl}/config/${appName}/${profile}`);
  if (!res.ok) throw new Error(`Config fetch failed (${res.status})`);
  const data = await res.json();
  return data.propertySources?.[0]?.source || {};
}

async function registerService(infraUrl, appName, port) {
  await fetch(`${infraUrl}/eureka/apps/${appName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instanceId: `${appName}-${port}`, host: '127.0.0.1', port })
  });
}

async function discoverServiceUrl(infraUrl, appName) {
  const res = await fetch(`${infraUrl}/eureka/apps/${appName}`);
  if (!res.ok) throw new Error(`Service ${appName} not found in registry`);
  const data = await res.json();
  // Simple client-side round-robin / random load balancing across UP instances
  const instances = data.instances || [];
  const chosen = instances[Math.floor(Math.random() * instances.length)];
  return chosen.url;
}

/**
 * Microservice 1: Account Service (like `trip-app` in icici-training-2025)
 */
function createAccountServiceApp(config = { currency: 'INR', minBalance: 500 }) {
  const app = express();
  app.use(express.json());

  const accounts = new Map([
    ['ACC-1001', { id: 'ACC-1001', holder: 'Aarav Sharma', balance: 50000, currency: config.currency }],
    ['ACC-1002', { id: 'ACC-1002', holder: 'Priya Nair', balance: 120000, currency: config.currency }]
  ]);

  app.get('/api/accounts/:id', (req, res) => {
    const acc = accounts.get(req.params.id);
    if (!acc) return res.status(404).json({ error: 'Account not found' });
    return res.json({ ...acc, minBalancePolicy: config.minBalance, servedByPort: req.socket.localPort });
  });

  app.post('/api/accounts/:id/debit', (req, res) => {
    const acc = accounts.get(req.params.id);
    const amount = Number(req.body?.amount);
    if (!acc) return res.status(404).json({ error: 'Account not found' });
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Invalid debit amount' });
    if (acc.balance - amount < config.minBalance) {
      return res.status(422).json({ error: `Cannot breach minimum balance of ${config.minBalance}` });
    }
    acc.balance -= amount;
    return res.json({ accountId: acc.id, debited: amount, remainingBalance: acc.balance });
  });

  return app;
}

/**
 * Microservice 2: Payment Service (like `trip-booking-app` in icici-training-2025)
 * Discovers `ACCOUNT-SERVICE` dynamically via Registry instead of hardcoding localhost:port!
 */
function createPaymentServiceApp({ infraUrl, config = { maxTransferLimit: 100000, timeoutMs: 2000 } }) {
  const app = express();
  app.use(express.json());

  app.post('/api/payments', async (req, res) => {
    const { fromAccountId, toAccountId, amount } = req.body || {};
    if (!fromAccountId || !toAccountId || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'fromAccountId, toAccountId, and positive amount required' });
    }
    if (amount > config.maxTransferLimit) {
      return res.status(422).json({ error: `Exceeds cloud-config maxTransferLimit (${config.maxTransferLimit})` });
    }

    try {
      // 1. Service Discovery lookup (equivalent to OpenFeign + Eureka `lb://account-service`)
      const accountServiceUrl = await discoverServiceUrl(infraUrl, 'ACCOUNT-SERVICE');

      // 2. Microservice-to-Microservice HTTP call with AbortSignal timeout
      const accRes = await fetch(`${accountServiceUrl}/api/accounts/${fromAccountId}/debit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
        signal: AbortSignal.timeout(config.timeoutMs)
      });
      const accData = await accRes.json();
      if (!accRes.ok) {
        return res.status(accRes.status).json({ error: accData.error, downstreamUrl: accountServiceUrl });
      }

      return res.status(201).json({
        paymentStatus: 'SETTLED',
        fromAccountId,
        toAccountId,
        amount,
        discoveredAccountService: accountServiceUrl,
        remainingBalance: accData.remainingBalance
      });
    } catch (err) {
      return res.status(503).json({ error: `Account service unavailable: ${err.message}` });
    }
  });

  return app;
}

/**
 * API Gateway (equivalent to `spring-api-gateway-app` routing `/api/accounts/**` & `/api/payments/**`)
 */
function createApiGatewayApp(infraUrl) {
  const app = express();
  app.use(express.json());

  const routes = [
    { prefix: '/accounts', targetApp: 'ACCOUNT-SERVICE', rewritePrefix: '/api/accounts' },
    { prefix: '/payments', targetApp: 'PAYMENT-SERVICE', rewritePrefix: '/api/payments' }
  ];

  app.use(async (req, res) => {
    const matched = routes.find((r) => req.path.startsWith(r.prefix));
    if (!matched) {
      return res.status(404).json({ gatewayError: `No route matched for ${req.path}` });
    }

    try {
      const targetBase = await discoverServiceUrl(infraUrl, matched.targetApp);
      const downstreamPath = req.originalUrl.replace(matched.prefix, matched.rewritePrefix);
      const upstreamRes = await fetch(`${targetBase}${downstreamPath}`, {
        method: req.method,
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-By': 'Express-API-Gateway' },
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body || {})
      });
      const data = await upstreamRes.json();
      res.setHeader('X-Gateway-Target', `${matched.targetApp} (${targetBase})`);
      return res.status(upstreamRes.status).json(data);
    } catch (err) {
      return res.status(502).json({ gatewayError: err.message });
    }
  });

  return app;
}

module.exports = {
  fetchCloudConfig,
  registerService,
  discoverServiceUrl,
  createAccountServiceApp,
  createPaymentServiceApp,
  createApiGatewayApp
};
