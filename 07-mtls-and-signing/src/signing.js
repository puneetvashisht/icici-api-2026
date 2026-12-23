'use strict';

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

// ============================================================
// 1. JSON Detached JWS (RFC 7515 / Open Banking x-jws-signature)
// ============================================================
function signDetachedJws(rawJsonString, privateKeyPem, kid = 'partner-tpp-01-qseal') {
  const header = {
    alg: 'RS256',
    kid,
    b64: false,
    crit: ['b64', 'iat'],
    iat: Math.floor(Date.now() / 1000)
  };
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${encodedHeader}.${rawJsonString}`);
  const signature = toBase64Url(signer.sign(privateKeyPem));
  return `${encodedHeader}..${signature}`;
}

function verifyDetachedJws(detachedJws, rawJsonBuffer, publicKeyPem) {
  if (!detachedJws || typeof detachedJws !== 'string') {
    return { valid: false, reason: 'Missing x-jws-signature header' };
  }
  const parts = detachedJws.split('.');
  if (parts.length !== 3 || parts[1] !== '') {
    return { valid: false, reason: 'Malformed detached JWS format (expected <header>..<signature>)' };
  }
  const [encodedHeader, , encodedSignature] = parts;
  let header;
  try {
    header = JSON.parse(fromBase64Url(encodedHeader).toString('utf8'));
  } catch {
    return { valid: false, reason: 'Invalid JWS header encoding' };
  }
  if (header.alg !== 'RS256') {
    return { valid: false, reason: `Unsupported JWS alg: ${header.alg}` };
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${encodedHeader}.${rawJsonBuffer.toString('utf8')}`);
  const ok = verifier.verify(publicKeyPem, fromBase64Url(encodedSignature));
  return ok ? { valid: true, header } : { valid: false, reason: 'JWS RSA-SHA256 signature mismatch (payload tampered?)' };
}

// ============================================================
// 2. XML Digital Signature (Enveloped XMLDSig with C14N)
// ============================================================

/**
 * Simple deterministic XML canonicalizer for demo XML payloads:
 * trims inter-tag whitespace and normalizes line endings (simulating Exclusive C14N).
 */
function canonicalizeXml(xml) {
  return xml
    .replace(/\r\n/g, '\n')
    .replace(/>\s+</g, '><')
    .trim();
}

function signXmlEnveloped(innerPaymentXml, privateKeyPem) {
  const canonicalBody = canonicalizeXml(innerPaymentXml);
  const digestBase64 = crypto.createHash('sha256').update(canonicalBody, 'utf8').digest('base64');

  const signedInfo = canonicalizeXml(`
    <SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">
      <CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>
      <SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>
      <Reference URI="">
        <DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
        <DigestValue>${digestBase64}</DigestValue>
      </Reference>
    </SignedInfo>
  `);

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signedInfo);
  const signatureValue = signer.sign(privateKeyPem, 'base64');

  const signatureBlock = `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfo}<SignatureValue>${signatureValue}</SignatureValue></Signature>`;
  // Insert <Signature> before closing root tag (Enveloped XMLDSig)
  return canonicalBody.replace(/(<\/[A-Za-z0-9_:-]+>)$/, `${signatureBlock}$1`);
}

function verifyXmlEnveloped(signedXml, publicKeyPem) {
  const sigMatch = signedXml.match(/<Signature[^>]*>([\s\S]*?)<\/Signature>/);
  if (!sigMatch) {
    return { valid: false, reason: 'Missing <Signature> element' };
  }

  const signedInfoMatch = sigMatch[1].match(/<SignedInfo[\s\S]*?<\/SignedInfo>/);
  const digestMatch = sigMatch[1].match(/<DigestValue>([^<]+)<\/DigestValue>/);
  const sigValMatch = sigMatch[1].match(/<SignatureValue>([^<]+)<\/SignatureValue>/);
  if (!signedInfoMatch || !digestMatch || !sigValMatch) {
    return { valid: false, reason: 'Incomplete XMLDSig structure' };
  }

  // Step 1: Verify RSA-SHA256 signature over canonicalized <SignedInfo>
  const canonicalSignedInfo = canonicalizeXml(signedInfoMatch[0]);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(canonicalSignedInfo);
  const sigOk = verifier.verify(publicKeyPem, sigValMatch[1].trim(), 'base64');
  if (!sigOk) {
    return { valid: false, reason: 'XMLDSig SignatureValue verification failed' };
  }

  // Step 2: Strip <Signature> and verify SHA-256 DigestValue over canonicalized document
  const docWithoutSignature = canonicalizeXml(signedXml.replace(sigMatch[0], ''));
  const actualDigest = crypto.createHash('sha256').update(docWithoutSignature, 'utf8').digest('base64');
  if (actualDigest !== digestMatch[1].trim()) {
    return { valid: false, reason: 'XML DigestValue mismatch (XML payload tampered!)' };
  }

  return { valid: true, digestBase64: actualDigest };
}

module.exports = {
  signDetachedJws,
  verifyDetachedJws,
  signXmlEnveloped,
  verifyXmlEnveloped
};
