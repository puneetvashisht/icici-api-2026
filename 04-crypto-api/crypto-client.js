'use strict';

const crypto = require('node:crypto');

const BASE_URL = process.env.CRYPTO_URL || 'http://localhost:3002';

async function postJson(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

async function runDemo() {
  console.log('--- 1. Password Hashing (scrypt + random salt) ---');
  const reg = await postJson('/crypto/register', { username: 'ananya', password: 'StrongBankPassword#2026' });
  console.log('Register:', reg);
  const loginOk = await postJson('/crypto/login', { username: 'ananya', password: 'StrongBankPassword#2026' });
  console.log('Login (valid):', loginOk);
  const loginBad = await postJson('/crypto/login', { username: 'ananya', password: 'WrongPassword' });
  console.log('Login (invalid):', loginBad);

  console.log('\n--- 2. Symmetric Encryption (AES-256-GCM) ---');
  const enc = await postJson('/crypto/symmetric/encrypt', { sensitiveField: 'PAN:ABCDE1234F' });
  console.log('Encrypted PII:', enc.data);
  const dec = await postJson('/crypto/symmetric/decrypt', enc.data);
  console.log('Decrypted PII:', dec.data);

  // Tamper test: modify authTag/ciphertext
  const tampered = await postJson('/crypto/symmetric/decrypt', { ...enc.data, ciphertext: 'AAAA' + enc.data.ciphertext.slice(4) });
  console.log('Tampered Ciphertext Result:', tampered);

  console.log('\n--- 3. Hybrid Asymmetric + Symmetric Envelope (RSA-OAEP + AES-256-GCM) ---');
  const pubRes = await fetch(`${BASE_URL}/crypto/public-key`).then((r) => r.json());

  // Client generates one-time AES-256 Data Encryption Key (DEK)
  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const sensitiveTx = JSON.stringify({ accountNo: '000405009912', amount: 75000, otpRef: '992811' });

  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ciphertext = Buffer.concat([cipher.update(sensitiveTx, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Client encrypts DEK with Server's RSA Public Key
  const encryptedDek = crypto.publicEncrypt(
    { key: pubRes.publicKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    dek
  );

  const hybridResult = await postJson('/crypto/hybrid/decrypt', {
    encryptedDek: encryptedDek.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: ciphertext.toString('base64')
  });
  console.log('Server Hybrid Decryption Result:', hybridResult);
}

runDemo().catch((err) => {
  console.error('Demo failed (is crypto-server.js running on port 3002?):', err.message);
  process.exit(1);
});
