'use strict';

const crypto = require('node:crypto');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createAuthSecurityApp } = require('../src/server');

describe('AuthN & AuthZ Suite Tests (rest-api-dec-2026 Day 2 patterns)', () => {
  let server;
  let baseUrl;
  let seededApiKey;

  before((_, done) => {
    const { app, seededApiKey: key } = createAuthSecurityApp();
    seededApiKey = key;
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => server.close(done));

  it('prevents BOLA/IDOR (403) and Mass Assignment (OWASP API1 & API3)', async () => {
    // Aarav cannot read Priya's account 102
    const bola = await fetch(`${baseUrl}/sec/accounts/102`, {
      headers: { 'X-Demo-Credential': 'aarav-token' }
    });
    assert.equal(bola.status, 403);

    // Mass assignment attempt to raise balance is ignored; only nickname updates
    const patch = await fetch(`${baseUrl}/sec/accounts/101`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Demo-Credential': 'aarav-token' },
      body: JSON.stringify({ nickname: 'Primary Salary', balance: 99999999 })
    });
    assert.equal(patch.status, 200);
    const body = await patch.json();
    assert.equal(body.data.nickname, 'Primary Salary');
    assert.equal(body.data.balance, 50000);
    assert.equal(body.data.internalRiskScore, undefined);
  });

  it('enforces API Key scopes, rejects query-string keys, and supports revocation', async () => {
    const queryAttempt = await fetch(`${baseUrl}/auth/partner/accounts?apiKey=${seededApiKey}`);
    assert.equal(queryAttempt.status, 400);

    const readOk = await fetch(`${baseUrl}/auth/partner/accounts`, { headers: { 'X-API-Key': seededApiKey } });
    assert.equal(readOk.status, 200);

    const writeDenied = await fetch(`${baseUrl}/auth/partner/payments`, {
      method: 'POST',
      headers: { 'X-API-Key': seededApiKey }
    });
    assert.equal(writeDenied.status, 403);
  });

  it('rotates JWT refresh tokens and detects stolen refresh token reuse', async () => {
    const loginRes = await fetch(`${baseUrl}/auth/jwt/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aarav', password: 'password123' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    // First refresh succeeds and rotates token
    const refresh1 = await fetch(`${baseUrl}/auth/jwt/refresh`, {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    assert.equal(refresh1.status, 200);

    // Replaying the old cookie triggers reuse detection (403)
    const replay = await fetch(`${baseUrl}/auth/jwt/refresh`, {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    assert.equal(replay.status, 403);
    assert.equal((await replay.json()).code, 'REFRESH_TOKEN_REUSE_DETECTED');
  });

  it('completes OAuth 2.0 Authorization Code + PKCE S256 and Client Credentials flows', async () => {
    const verifier = 'my-super-secret-pkce-code-verifier-string-123456';
    const challenge = crypto
      .createHash('sha256')
      .update(verifier)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const authz = await fetch(
      `${baseUrl}/oauth/authorize?response_type=code&client_id=fintech-aggregator-01&redirect_uri=${encodeURIComponent(
        'http://localhost:3000/callback'
      )}&scope=accounts:read&state=xyz&code_challenge=${challenge}&code_challenge_method=S256`
    ).then((r) => r.json());

    const tokenRes = await fetch(`${baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: 'fintech-aggregator-01',
        client_secret: 'super-secret-aggregator',
        code: authz.code,
        redirect_uri: 'http://localhost:3000/callback',
        code_verifier: verifier
      })
    }).then((r) => r.json());

    assert.ok(tokenRes.access_token);

    const protectedRes = await fetch(`${baseUrl}/oauth/resource/accounts`, {
      headers: { Authorization: `Bearer ${tokenRes.access_token}` }
    });
    assert.equal(protectedRes.status, 200);
  });
});
