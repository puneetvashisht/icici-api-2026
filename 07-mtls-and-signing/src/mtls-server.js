'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { createMtlsSignedApp } = require('./mtls-app');

const PORT = Number(process.env.MTLS_PORT) || 8443;
const CERTS_DIR = path.join(__dirname, '..', 'certs');

if (!fs.existsSync(path.join(CERTS_DIR, 'server.crt'))) {
  console.error('Missing certs! Run: npm run certs');
  process.exit(1);
}

const tlsOptions = {
  key: fs.readFileSync(path.join(CERTS_DIR, 'server.key')),
  cert: fs.readFileSync(path.join(CERTS_DIR, 'server.crt')),
  ca: fs.readFileSync(path.join(CERTS_DIR, 'ca.crt')),
  requestCert: true, // Ask client for its certificate (Step 3 of mTLS handshake)
  rejectUnauthorized: true // Reject clients without a certificate signed by our CA
};

const signingPublicKeyPem = fs.readFileSync(path.join(CERTS_DIR, 'signing-public.pem'), 'utf8');
const app = createMtlsSignedApp({ signingPublicKeyPem });

https.createServer(tlsOptions, app).listen(PORT, () => {
  console.log(`[Express mTLS Server] Listening on https://localhost:${PORT} (2-Way SSL enforced)`);
});
