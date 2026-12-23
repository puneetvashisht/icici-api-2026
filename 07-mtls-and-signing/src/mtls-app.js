'use strict';

const express = require('express');
const { verifyDetachedJws, verifyXmlEnveloped } = require('./signing');

/**
 * Express app secured behind Two-Way SSL (mTLS) + Request Digital Signing.
 */
function createMtlsSignedApp({ signingPublicKeyPem }) {
  const app = express();

  // Middleware: inspect peer client certificate from the TLS socket
  app.use((req, res, next) => {
    const cert = req.socket.getPeerCertificate ? req.socket.getPeerCertificate() : {};
    if (!req.client?.authorized) {
      return res.status(401).json({
        code: 'MTLS_CLIENT_CERT_REQUIRED',
        message: 'Valid CA-signed client certificate required for Two-Way SSL.'
      });
    }
    req.mtlsPeer = {
      subjectCN: cert.subject?.CN || 'unknown',
      issuerCN: cert.issuer?.CN || 'unknown',
      serialNumber: cert.serialNumber
    };
    return next();
  });

  app.get('/api/mtls/whoami', (req, res) => {
    res.json({
      message: '2-Way SSL (mTLS) Handshake Succeeded!',
      clientCertificate: req.mtlsPeer
    });
  });

  // Use express.raw() so JWS signature verification hashes the EXACT wire bytes!
  app.post('/api/json/payments', express.raw({ type: 'application/json' }), (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const jwsHeader = req.get('x-jws-signature');
    const check = verifyDetachedJws(jwsHeader, rawBody, signingPublicKeyPem);

    if (!check.valid) {
      return res.status(401).json({
        code: 'INVALID_JWS_SIGNATURE',
        message: check.reason,
        mtlsPeer: req.mtlsPeer.subjectCN
      });
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    return res.status(201).json({
      status: 'ACCEPTED',
      channel: 'mTLS + Detached JWS (RS256)',
      mtlsClientCN: req.mtlsPeer.subjectCN,
      jwsKeyId: check.header.kid,
      payment: payload
    });
  });

  // XML Digital Signature (XMLDSig) endpoint
  app.post('/api/xml/payments', express.text({ type: ['application/xml', 'text/xml'] }), (req, res) => {
    const xmlBody = typeof req.body === 'string' ? req.body : '';
    const check = verifyXmlEnveloped(xmlBody, signingPublicKeyPem);

    if (!check.valid) {
      return res.status(401).json({
        code: 'INVALID_XML_SIGNATURE',
        message: check.reason,
        mtlsPeer: req.mtlsPeer.subjectCN
      });
    }

    return res.status(201).json({
      status: 'ACCEPTED',
      channel: 'mTLS + Enveloped XMLDSig (RSA-SHA256)',
      mtlsClientCN: req.mtlsPeer.subjectCN,
      verifiedDigestSha256: check.digestBase64
    });
  });

  return app;
}

module.exports = { createMtlsSignedApp };
