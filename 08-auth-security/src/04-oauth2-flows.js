'use strict';

const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

/**
 * Adapted from rest-api-dec-2026/day-2/04-oauth2-framework
 * Demonstrates OAuth 2.0:
 * 1. Client Credentials Flow (Machine-to-Machine / Partner Bank)
 * 2. Authorization Code + PKCE (S256) + state CSRF protection
 * 3. Resource Server scope enforcement (`accounts:read`, `payments:write`)
 */
function createOAuth2Router({ tokenSecret = 'oauth2-demo-signing-secret' } = {}) {
  const router = express.Router();

  const clients = new Map([
    [
      'fintech-aggregator-01',
      {
        clientId: 'fintech-aggregator-01',
        clientSecret: 'super-secret-aggregator',
        redirectUris: ['http://localhost:3000/callback'],
        allowedScopes: ['accounts:read', 'payments:write']
      }
    ],
    [
      'erp-m2m-service',
      {
        clientId: 'erp-m2m-service',
        clientSecret: 'erp-secret-key',
        redirectUris: [],
        allowedScopes: ['accounts:read']
      }
    ]
  ]);

  const authCodes = new Map();

  // Authorization Endpoint (Consent simulation -> returns code + state)
  router.get('/authorize', (req, res) => {
    const { response_type, client_id, redirect_uri, scope = 'accounts:read', state, code_challenge, code_challenge_method } = req.query;
    const client = clients.get(client_id);
    if (!client) return res.status(400).json({ error: 'invalid_client' });
    if (response_type !== 'code') return res.status(400).json({ error: 'unsupported_response_type' });
    if (!client.redirectUris.includes(redirect_uri)) return res.status(400).json({ error: 'invalid_redirect_uri' });
    if (!code_challenge || code_challenge_method !== 'S256') {
      return res.status(400).json({ error: 'invalid_request', error_description: 'PKCE S256 required' });
    }

    const code = crypto.randomBytes(16).toString('hex');
    authCodes.set(code, {
      clientId: client_id,
      redirectUri: redirect_uri,
      scope,
      codeChallenge: code_challenge,
      sub: 'cust-aarav-9001',
      used: false
    });

    return res.json({ code, state, redirectTo: `${redirect_uri}?code=${code}&state=${encodeURIComponent(state || '')}` });
  });

  // Token Endpoint (supports client_credentials AND authorization_code + PKCE)
  router.post('/token', (req, res) => {
    const { grant_type, client_id, client_secret, code, redirect_uri, code_verifier, scope } = req.body || {};
    const client = clients.get(client_id);
    if (!client || client.clientSecret !== client_secret) {
      return res.status(401).json({ error: 'invalid_client' });
    }

    if (grant_type === 'client_credentials') {
      const requested = String(scope || client.allowedScopes[0]).split(' ');
      const granted = requested.filter((s) => client.allowedScopes.includes(s));
      const accessToken = jwt.sign({ sub: client_id, scope: granted.join(' '), grant: 'client_credentials' }, tokenSecret, { expiresIn: '10m' });
      return res.json({ access_token: accessToken, token_type: 'Bearer', expires_in: 600, scope: granted.join(' ') });
    }

    if (grant_type === 'authorization_code') {
      const record = authCodes.get(code);
      if (!record || record.used || record.clientId !== client_id || record.redirectUri !== redirect_uri) {
        return res.status(400).json({ error: 'invalid_grant' });
      }
      const expectedChallenge = crypto
        .createHash('sha256')
        .update(String(code_verifier || ''))
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

      if (expectedChallenge !== record.codeChallenge) {
        return res.status(400).json({ error: 'invalid_grant', error_description: 'PKCE code_verifier mismatch' });
      }

      record.used = true;
      const accessToken = jwt.sign({ sub: record.sub, client_id, scope: record.scope, grant: 'authorization_code' }, tokenSecret, { expiresIn: '10m' });
      return res.json({ access_token: accessToken, token_type: 'Bearer', expires_in: 600, scope: record.scope });
    }

    return res.status(400).json({ error: 'unsupported_grant_type' });
  });

  // Protected Open Banking Resource Server Endpoint
  function requireOAuthScope(requiredScope) {
    return (req, res, next) => {
      const [scheme, token] = (req.get('Authorization') || '').split(' ');
      if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'unauthorized' });
      try {
        const claims = jwt.verify(token, tokenSecret);
        const scopes = String(claims.scope || '').split(' ');
        if (!scopes.includes(requiredScope)) {
          return res.status(403).json({ error: 'insufficient_scope', required: requiredScope });
        }
        req.oauth = claims;
        return next();
      } catch {
        return res.status(401).json({ error: 'invalid_token' });
      }
    };
  }

  router.get('/resource/accounts', requireOAuthScope('accounts:read'), (req, res) => {
    res.json({ subject: req.oauth.sub, grant: req.oauth.grant, accounts: [{ id: 'ACC-1001', balance: 50000 }] });
  });

  return router;
}

module.exports = { createOAuth2Router };
