'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { BankingService } = require('../banking-service');
const { createApp } = require('../src/app');

describe('1. Unit Tests — BankingService Domain Logic', () => {
  it('lists seeded accounts', () => {
    const svc = new BankingService();
    const accounts = svc.listAccounts();
    assert.equal(accounts.length, 3);
    assert.equal(accounts[0].id, 'ACC-1001');
  });

  it('creates a new account with valid input', () => {
    const svc = new BankingService();
    const acc = svc.createAccount({ holderName: 'Neha Kulkarni', accountType: 'SAVINGS', initialDeposit: 10000 });
    assert.equal(acc.id, 'ACC-1004');
    assert.equal(acc.balance, 10000);
  });

  it('rejects negative initialDeposit (Boundary Test)', () => {
    const svc = new BankingService();
    assert.throws(
      () => svc.createAccount({ holderName: 'Invalid User', initialDeposit: -100 }),
      (err) => err.status === 400 && err.code === 'VALIDATION_ERROR'
    );
  });

  it('prevents overdraft with 422 INSUFFICIENT_FUNDS', () => {
    const svc = new BankingService();
    assert.throws(
      () => svc.transferFunds({ fromAccountId: 'ACC-1003', toAccountId: 'ACC-1001', amount: 99999 }),
      (err) => err.status === 422 && err.code === 'INSUFFICIENT_FUNDS'
    );
  });
});

describe('2. Integration Tests — Express REST Endpoints', () => {
  let server;
  let baseUrl;

  before((_, done) => {
    const app = createApp();
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => {
    server.close(done);
  });

  it('GET /api/health returns UP with Express framework tag', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.framework, 'Express');
  });

  it('GET /api/auth-check rejects missing Basic auth (401) and accepts valid Basic auth (200)', async () => {
    const unauth = await fetch(`${baseUrl}/api/auth-check`);
    assert.equal(unauth.status, 401);

    const token = Buffer.from('icici_dev:openbanking123').toString('base64');
    const auth = await fetch(`${baseUrl}/api/auth-check`, {
      headers: { Authorization: `Basic ${token}` }
    });
    assert.equal(auth.status, 200);
    const data = await auth.json();
    assert.equal(data.authenticated, true);
  });

  it('POST /api/transfers enforces Idempotency-Key across retries', async () => {
    const idemKey = 'test-idem-key-123';
    const payload = { fromAccountId: 'ACC-1001', toAccountId: 'ACC-1002', amount: 2500, currency: 'INR' };

    const first = await fetch(`${baseUrl}/api/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
      body: JSON.stringify(payload)
    });
    assert.equal(first.status, 201);
    const firstBody = await first.json();
    assert.equal(firstBody.idempotentReplay, false);

    const replay = await fetch(`${baseUrl}/api/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
      body: JSON.stringify(payload)
    });
    assert.equal(replay.status, 200);
    const replayBody = await replay.json();
    assert.equal(replayBody.idempotentReplay, true);
    assert.equal(replayBody.transactionId, firstBody.transactionId);
  });
});
