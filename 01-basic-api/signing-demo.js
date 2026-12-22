'use strict';

/**
 * Module 3 Demonstration: Digital Signing of API Requests (JSON JWS + XML XMLDSig concepts)
 * Zero external dependencies — uses built-in Node.js `node:crypto`.
 */

const crypto = require('node:crypto');

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

// 1. Generate RSA-2048 Key Pair (simulating Partner Bank QSEAL / Signing Key)
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

// ============================================================
// PART A: JSON Digital Signing (Detached JWS - RFC 7515 / PSD2)
// ============================================================
const jsonPayload = JSON.stringify({
  fromAccountId: 'ACC-1001',
  toAccountId: 'ACC-1002',
  amount: 25000,
  currency: 'INR'
});

const jwsHeader = {
  alg: 'RS256',
  kid: 'partner-bank-qseal-2026',
  b64: false,
  crit: ['b64', 'iat'],
  iat: Math.floor(Date.now() / 1000)
};

const encodedHeader = toBase64Url(JSON.stringify(jwsHeader));
const signingInput = `${encodedHeader}.${jsonPayload}`;

const signer = crypto.createSign('RSA-SHA256');
signer.update(signingInput);
const jwsSignature = toBase64Url(signer.sign(privateKey));

// Detached JWS omits payload between the two dots: <header>..<signature>
const detachedJws = `${encodedHeader}..${jwsSignature}`;

console.log('=== 1. JSON Detached JWS (x-jws-signature) ===');
console.log('Payload:', jsonPayload);
console.log('x-jws-signature:', detachedJws);

// Server-side verification
function verifyDetachedJws(detachedHeaderVal, rawBody, pubKeyPem) {
  const [hdr, emptyPayload, sig] = detachedHeaderVal.split('.');
  if (emptyPayload !== '') throw new Error('Expected detached JWS');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${hdr}.${rawBody}`);
  return verifier.verify(pubKeyPem, fromBase64Url(sig));
}

console.log('Verify Authentic Payload:', verifyDetachedJws(detachedJws, jsonPayload, publicKey));
const tamperedPayload = jsonPayload.replace('25000', '95000');
console.log('Verify Tampered Payload :', verifyDetachedJws(detachedJws, tamperedPayload, publicKey));

// ============================================================
// PART B: XML Digital Signing Concept (Digest + RSA-SHA256)
// ============================================================
const canonicalXmlBody = '<PaymentRequest><Amount>25000</Amount><Currency>INR</Currency></PaymentRequest>';
const digestBase64 = crypto.createHash('sha256').update(canonicalXmlBody, 'utf8').digest('base64');

const signedInfoXml = `<SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><Reference URI=""><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>${digestBase64}</DigestValue></Reference></SignedInfo>`;

const xmlSigner = crypto.createSign('RSA-SHA256');
xmlSigner.update(signedInfoXml);
const xmlSignatureValue = xmlSigner.sign(privateKey, 'base64');

console.log('\n=== 2. XML Digital Signature (XMLDSig Concept) ===');
console.log('Canonical XML Digest (SHA-256):', digestBase64);
console.log('SignatureValue (RSA-SHA256):', xmlSignatureValue.slice(0, 64) + '...');

const xmlVerifier = crypto.createVerify('RSA-SHA256');
xmlVerifier.update(signedInfoXml);
console.log('Verify XML Signature:', xmlVerifier.verify(publicKey, xmlSignatureValue, 'base64'));
