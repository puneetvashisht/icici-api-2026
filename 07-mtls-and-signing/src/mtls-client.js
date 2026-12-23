'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { signDetachedJws, signXmlEnveloped } = require('./signing');

const CERTS_DIR = path.join(__dirname, '..', 'certs');
const PORT = Number(process.env.MTLS_PORT) || 8443;

function mtlsRequest({ method, reqPath, headers = {}, body = '', withClientCert = true }) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: reqPath,
      method,
      ca: fs.readFileSync(path.join(CERTS_DIR, 'ca.crt')),
      headers
    };

    if (withClientCert) {
      options.cert = fs.readFileSync(path.join(CERTS_DIR, 'client.crt'));
      options.key = fs.readFileSync(path.join(CERTS_DIR, 'client.key'));
    }

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function run() {
  const signingPrivateKey = fs.readFileSync(path.join(CERTS_DIR, 'signing-private.pem'), 'utf8');

  console.log('1. Testing mTLS Handshake WITH Client Certificate:');
  console.log(await mtlsRequest({ method: 'GET', reqPath: '/api/mtls/whoami' }));

  console.log('\n2. Testing mTLS WITHOUT Client Certificate (expected TLS handshake rejection):');
  try {
    await mtlsRequest({ method: 'GET', reqPath: '/api/mtls/whoami', withClientCert: false });
  } catch (err) {
    console.log('Rejected as expected:', err.code || err.message);
  }

  console.log('\n3. Testing JSON Payment with Detached JWS (x-jws-signature):');
  const jsonBody = JSON.stringify({ from: 'ACC-1001', to: 'ACC-1002', amount: 25000, currency: 'INR' });
  const jws = signDetachedJws(jsonBody, signingPrivateKey);
  console.log(
    await mtlsRequest({
      method: 'POST',
      reqPath: '/api/json/payments',
      headers: { 'Content-Type': 'application/json', 'x-jws-signature': jws },
      body: jsonBody
    })
  );

  console.log('\n4. Testing Tampered JSON Body with original JWS (expected 401):');
  console.log(
    await mtlsRequest({
      method: 'POST',
      reqPath: '/api/json/payments',
      headers: { 'Content-Type': 'application/json', 'x-jws-signature': jws },
      body: jsonBody.replace('25000', '999999')
    })
  );

  console.log('\n5. Testing XML Payment with Enveloped XMLDSig:');
  const rawXml = '<PaymentRequest><From>ACC-1001</From><To>ACC-1002</To><Amount>25000</Amount></PaymentRequest>';
  const signedXml = signXmlEnveloped(rawXml, signingPrivateKey);
  console.log(
    await mtlsRequest({
      method: 'POST',
      reqPath: '/api/xml/payments',
      headers: { 'Content-Type': 'application/xml' },
      body: signedXml
    })
  );
}

run().catch(console.error);
