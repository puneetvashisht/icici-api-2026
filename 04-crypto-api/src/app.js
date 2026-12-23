'use strict';

const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');

const SYMMETRIC_MASTER_KEY = crypto.randomBytes(32); // AES-256 key
const HMAC_SHARED_SECRET = crypto.randomBytes(32);
const { publicKey: serverPublicKey, privateKey: serverPrivateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf);
}

function aesGcmEncrypt(plaintext, key = SYMMETRIC_MASTER_KEY) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    algorithm: 'AES-256-GCM',
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

function aesGcmDecrypt({ iv, authTag, ciphertext }, key = SYMMETRIC_MASTER_KEY) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

function createCryptoApp() {
  const app = express();
  const users = new Map();

  app.use(helmet());
  app.use(express.json({ limit: '512kb' }));

  app.get('/crypto/public-key', (_req, res) => {
    res.json({ algorithm: 'RSA-OAEP-SHA256', publicKeyPem: serverPublicKey });
  });

  // 1. Hashing Demo: Register user with salted scrypt password hash
  app.post('/crypto/register', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || username.length < 3 || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'username (>=3 chars) and password (>=8 chars) required.' });
    }
    const storedHash = hashPassword(password);
    users.set(username, storedHash);
    return res.status(201).json({
      message: 'User registered with salted scrypt hash (irreversible).',
      username,
      storedHashPreview: storedHash.slice(0, 40) + '...'
    });
  });

  // 2. Hashing Verification Demo
  app.post('/crypto/login', (req, res) => {
    const { username, password } = req.body || {};
    const storedHash = users.get(username);
    if (!storedHash || !verifyPassword(String(password || ''), storedHash)) {
      return res.status(401).json({ authenticated: false, error: 'Invalid credentials' });
    }
    return res.json({ authenticated: true, username });
  });

  // 3. Symmetric Encryption / Decryption Demo (AES-256-GCM)
  app.post('/crypto/symmetric/encrypt', (req, res) => {
    const { sensitiveField } = req.body || {};
    if (typeof sensitiveField !== 'string' || !sensitiveField.trim()) {
      return res.status(400).json({ error: 'sensitiveField string is required.' });
    }
    return res.json(aesGcmEncrypt(sensitiveField));
  });

  app.post('/crypto/symmetric/decrypt', (req, res) => {
    const { iv, authTag, ciphertext } = req.body || {};
    if (!iv || !authTag || !ciphertext) {
      return res.status(400).json({ error: 'iv, authTag, and ciphertext are required.' });
    }
    try {
      return res.json({ plaintext: aesGcmDecrypt({ iv, authTag, ciphertext }) });
    } catch {
      return res.status(400).json({ error: 'Decryption failed (tampered ciphertext or wrong key/tag).' });
    }
  });

  // 4. Hybrid Asymmetric Decryption Demo (RSA-OAEP wraps AES-256-GCM DEK)
  app.post('/crypto/hybrid/decrypt', (req, res) => {
    const { encryptedDek, iv, authTag, ciphertext } = req.body || {};
    if (!encryptedDek || !iv || !authTag || !ciphertext) {
      return res.status(400).json({ error: 'encryptedDek, iv, authTag, and ciphertext are required.' });
    }
    try {
      const dek = crypto.privateDecrypt(
        { key: serverPrivateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(encryptedDek, 'base64')
      );
      const decryptedPayload = aesGcmDecrypt({ iv, authTag, ciphertext }, dek);
      return res.json({
        status: 'DECRYPTED_HYBRID_ENVELOPE',
        payload: JSON.parse(decryptedPayload)
      });
    } catch {
      return res.status(400).json({ error: 'Hybrid decryption failed.' });
    }
  });

  // 5. HMAC-SHA256 Integrity Check Demo
  app.post('/crypto/hmac/sign', (req, res) => {
    const payload = req.body || {};
    const hmac = crypto.createHmac('sha256', HMAC_SHARED_SECRET).update(JSON.stringify(payload)).digest('hex');
    return res.json({ payload, hmacSha256: hmac });
  });

  return app;
}

module.exports = { createCryptoApp, hashPassword, verifyPassword, aesGcmEncrypt, aesGcmDecrypt };
