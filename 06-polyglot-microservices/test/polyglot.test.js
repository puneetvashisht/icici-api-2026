'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createPlatformInfraApp } = require('../src/platform-infra');
const {
  fetchCloudConfig,
  registerService,
  createAccountServiceApp,
  createPaymentServiceApp,
  createApiGatewayApp
} = require('../src/services');

describe('Polyglot Microservices (Config + Discovery + Service-to-Service + API Gateway)', () => {
  const servers = [];
  let gatewayUrl;

  before(async () => {
    const listen = (app) =>
      new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => {
          servers.push(s);
          resolve(s.address().port);
        });
      });

    const infraPort = await listen(createPlatformInfraApp().app);
    const infraUrl = `http://127.0.0.1:${infraPort}`;

    const accConfig = await fetchCloudConfig(infraUrl, 'account-service', 'prod');
    const accPort = await listen(createAccountServiceApp(accConfig));
    await registerService(infraUrl, 'ACCOUNT-SERVICE', accPort);

    const payConfig = await fetchCloudConfig(infraUrl, 'payment-service', 'prod');
    const payPort = await listen(createPaymentServiceApp({ infraUrl, config: payConfig }));
    await registerService(infraUrl, 'PAYMENT-SERVICE', payPort);

    const gwPort = await listen(createApiGatewayApp(infraUrl));
    gatewayUrl = `http://127.0.0.1:${gwPort}`;
  });

  after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

  it('routes /accounts/:id through API Gateway to discovered Account Service with Cloud Config', async () => {
    const res = await fetch(`${gatewayUrl}/accounts/ACC-1001`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.id, 'ACC-1001');
    assert.equal(data.minBalancePolicy, 1000); // from 'prod' Cloud Config
    assert.match(res.headers.get('x-gateway-target'), /ACCOUNT-SERVICE/);
  });

  it('executes Gateway -> Payment Service -> Discovered Account Service debit call', async () => {
    const res = await fetch(`${gatewayUrl}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromAccountId: 'ACC-1001', toAccountId: 'ACC-1002', amount: 4000 })
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.paymentStatus, 'SETTLED');
    assert.equal(body.remainingBalance, 46000);
  });
});
