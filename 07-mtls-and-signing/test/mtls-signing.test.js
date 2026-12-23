'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { execFileSync } = require('node:child_process');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMtlsSignedApp } = require('../src/mtls-app');
const { signDetachedJws, signXmlEnveloped } = require('../src/signing');

const ROOT_DIR = path.join(__dirname, '..');
const CERTS_DIR = path.join(ROOT_DIR, 'certs');

function requestMtls(port, { method, reqPath, headers = {}, body = '', withClientCert = true }) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'localhost',
        port,
        path: reqPath,
        method,
        ca: fs.readFileSync(path.join(CERTS_DIR, 'ca.crt')),
        ...(withClientCert
          ? {
              cert: fs.readFileSync(path.join(CERTS_DIR, 'client.crt')),
              key: fs.readFileSync(path.join(CERTS_DIR, 'client.key'))
            }
          : {}),
        headers
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

describe('Two-Way SSL (mTLS) + JSON Detached JWS + XMLDSig Express Tests', () => {
  let server;
  let port;
  let signingPrivateKey;

  before((_, done) => {
    if (!fs.existsSync(path.join(CERTS_DIR, 'server.crt'))) {
      execFileSync(process.execPath, ['generate-certs.js'], { cwd: ROOT_DIR });
    }
    signingPrivateKey = fs.readFileSync(path.join(CERTS_DIR, 'signing-private.pem'), 'utf8');
    const signingPublicKeyPem = fs.readFileSync(path.join(CERTS_DIR, 'signing-public.pem'), 'utf8');

    const app = createMtlsSignedApp({ signingPublicKeyPem });
    server = https.createServer(
      {
        key: fs.readFileSync(path.join(CERTS_DIR, 'server.key')),
        cert: fs.readFileSync(path.join(CERTS_DIR, 'server.crt')),
        ca: fs.readFileSync(path.join(CERTS_DIR, 'ca.crt')),
        requestCert: true,
        rejectUnauthorized: true
      },
      app
    );
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      done();
    });
  });

  after((_, done) => server.close(done));

  it('completes 2-way SSL handshake when valid client cert is presented', async () => {
    const res = await requestMtls(port, { method: 'GET', reqPath: '/api/mtls/whoami' });
    assert.equal(res.status, 200);
    assert.equal(res.body.clientCertificate.subjectCN, 'partner-tpp-01');
  });

  it('rejects TLS connection when client certificate is omitted', async () => {
    await assert.rejects(() =>
      requestMtls(port, { method: 'GET', reqPath: '/api/mtls/whoami', withClientCert: false })
    );
  });

  it('verifies valid JSON Detached JWS and rejects tampered JSON body', async () => {
    const jsonBody = JSON.stringify({ from: 'ACC-1001', to: 'ACC-1002', amount: 12000 });
    const jws = signDetachedJws(jsonBody, signingPrivateKey);

    const ok = await requestMtls(port, {
      method: 'POST',
      reqPath: '/api/json/payments',
      headers: { 'Content-Type': 'application/json', 'x-jws-signature': jws },
      body: jsonBody
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.mtlsClientCN, 'partner-tpp-01');

    const tampered = await requestMtls(port, {
      method: 'POST',
      reqPath: '/api/json/payments',
      headers: { 'Content-Type': 'application/json', 'x-jws-signature': jws },
      body: jsonBody.replace('12000', '99000')
    });
    assert.equal(tampered.status, 401);
    assert.equal(tampered.body.code, 'INVALID_JWS_SIGNATURE');
  });

  it('verifies valid Enveloped XMLDSig and rejects tampered XML payload', async () => {
    const rawXml = '<PaymentRequest><Amount>5000</Amount><Currency>INR</Currency></PaymentRequest>';
    const signedXml = signXmlEnveloped(rawXml, signingPrivateKey);

    const ok = await requestMtls(port, {
      method: 'POST',
      reqPath: '/api/xml/payments',
      headers: { 'Content-Type': 'application/xml' },
      body: signedXml
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.status, 'ACCEPTED');

    const tamperedXml = signedXml.replace('<Amount>5000</Amount>', '<Amount>500000</Amount>');
    const bad = await requestMtls(port, {
      method: 'POST',
      reqPath: '/api/xml/payments',
      headers: { 'Content-Type': 'application/xml' },
      body: tamperedXml
    });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.code, 'INVALID_XML_SIGNATURE');
  });
});
