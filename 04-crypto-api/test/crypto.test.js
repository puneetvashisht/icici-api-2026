'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createCryptoApp, hashPassword, verifyPassword, aesGcmEncrypt, aesGcmDecrypt } = require('../src/app');

describe('Crypto API Unit & Express Route Tests', () => {
  let server;
  let baseUrl;

  before((_, done) => {
    server = createCryptoApp().listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => server.close(done));

  it('hashes and verifies passwords with scrypt + timingSafeEqual', () => {
    const hash = hashPassword('BankPass#2026');
    assert.equal(verifyPassword('BankPass#2026', hash), true);
    assert.equal(verifyPassword('WrongPass', hash), false);
  });

  it('encrypts and decrypts PII with AES-256-GCM and rejects tampering', () => {
    const envelope = aesGcmEncrypt('PAN:ABCDE1234F');
    assert.equal(aesGcmDecrypt(envelope), 'PAN:ABCDE1234F');
    assert.throws(() => aesGcmDecrypt({ ...envelope, ciphertext: 'AAAA' + envelope.ciphertext.slice(4) }));
  });

  it('registers, logs in, and encrypts via Express HTTP endpoints', async () => {
    const reg = await fetch(`${baseUrl}/crypto/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'rohit', password: 'StrongPassword#1' })
    });
    assert.equal(reg.status, 201);

    const enc = await fetch(`${baseUrl}/crypto/symmetric/encrypt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sensitiveField: 'ACC-99887766' })
    }).then((r) => r.json());

    const dec = await fetch(`${baseUrl}/crypto/symmetric/decrypt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enc)
    }).then((r) => r.json());

    assert.equal(dec.plaintext, 'ACC-99887766');
  });
});
