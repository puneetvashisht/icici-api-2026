'use strict';

const express = require('express');

/**
 * Lightweight Express simulator of:
 * 1) Spring Cloud Config Server (port 8888 style: GET /:app/:profile)
 * 2) Eureka Service Registry (port 8761 style: POST /eureka/apps/:appName, GET /eureka/apps/:appName)
 *
 * In a mixed Java + Node.js deployment, replace this process with the Java
 * `spring-cloud-config-server` (port 8888) and `eureka-server-app` (port 8761)
 * from https://github.com/puneetvashisht/icici-training-2025/tree/main/microservices
 */
function createPlatformInfraApp() {
  const app = express();
  app.use(express.json());

  // Centralized Config Repository (equivalent to icici-config-repo in Git)
  const configRepo = {
    'account-service': {
      default: { currency: 'INR', minBalance: 500, serviceBanner: 'Central Config v1 (Default)' },
      prod: { currency: 'INR', minBalance: 1000, serviceBanner: 'Central Config v1 (Production)' }
    },
    'payment-service': {
      default: { maxTransferLimit: 100000, retryAttempts: 2, timeoutMs: 2000 },
      prod: { maxTransferLimit: 500000, retryAttempts: 3, timeoutMs: 1500 }
    }
  };

  // In-memory Service Registry (appName -> list of instances)
  const registry = new Map();

  // --- Cloud Config Endpoints ---
  app.get('/config/:appName/:profile', (req, res) => {
    const appCfg = configRepo[req.params.appName];
    if (!appCfg) {
      return res.status(404).json({ error: `No config found for ${req.params.appName}` });
    }
    const profileCfg = appCfg[req.params.profile] || appCfg.default;
    return res.json({
      name: req.params.appName,
      profiles: [req.params.profile],
      propertySources: [{ name: `git://icici-config-repo/${req.params.appName}`, source: profileCfg }]
    });
  });

  // --- Service Discovery Endpoints ---
  app.post('/eureka/apps/:appName', (req, res) => {
    const appName = req.params.appName.toUpperCase();
    const { instanceId, host = '127.0.0.1', port } = req.body || {};
    if (!port) return res.status(400).json({ error: 'port is required' });

    const instances = registry.get(appName) || [];
    const filtered = instances.filter((i) => i.instanceId !== instanceId);
    filtered.push({
      instanceId: instanceId || `${appName}-${port}`,
      app: appName,
      host,
      port,
      url: `http://${host}:${port}`,
      status: 'UP',
      lastHeartbeat: new Date().toISOString()
    });
    registry.set(appName, filtered);
    return res.status(204).end();
  });

  app.get('/eureka/apps', (_req, res) => {
    const applications = {};
    for (const [name, list] of registry.entries()) {
      applications[name] = list;
    }
    res.json({ applications });
  });

  app.get('/eureka/apps/:appName', (req, res) => {
    const list = registry.get(req.params.appName.toUpperCase()) || [];
    if (list.length === 0) {
      return res.status(404).json({ error: `No UP instances for ${req.params.appName}` });
    }
    return res.json({ application: req.params.appName.toUpperCase(), instances: list });
  });

  return { app, registry };
}

module.exports = { createPlatformInfraApp };
