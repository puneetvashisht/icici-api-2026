'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const forge = require('node-forge');

const certsDir = path.join(__dirname, 'certs');
const validityDays = 365;

function createKeyPair() {
  return forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
}

function createCertificate({ keys, subject, issuer, issuerKey, extensions }) {
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = keys.publicKey;
  const serialNumber = crypto.randomBytes(16);
  serialNumber[0] = (serialNumber[0] & 0x7f) || 0x01;
  certificate.serialNumber = serialNumber.toString('hex');
  certificate.validity.notBefore = new Date();
  certificate.validity.notAfter = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000);
  certificate.setSubject(subject);
  certificate.setIssuer(issuer);
  certificate.setExtensions(extensions);
  certificate.sign(issuerKey, forge.md.sha256.create());
  return certificate;
}

function subject(organizationName, commonName) {
  return [
    { name: 'countryName', value: 'IN' },
    { name: 'stateOrProvinceName', value: 'MH' },
    { name: 'organizationName', value: organizationName },
    { name: 'commonName', value: commonName }
  ];
}

fs.mkdirSync(certsDir, { recursive: true });

console.log('1. Generating Training Root CA (Truststore root)...');
const caKeys = createKeyPair();
const caSubject = subject('ICICI-Training', 'ICICI-Training-Root-CA');
const caCertificate = createCertificate({
  keys: caKeys,
  subject: caSubject,
  issuer: caSubject,
  issuerKey: caKeys.privateKey,
  extensions: [
    { name: 'basicConstraints', cA: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, digitalSignature: true, keyEncipherment: true }
  ]
});

console.log('2. Generating Server Certificate (with localhost SAN)...');
const serverKeys = createKeyPair();
const serverCertificate = createCertificate({
  keys: serverKeys,
  subject: subject('ICICI-Training', 'localhost'),
  issuer: caSubject,
  issuerKey: caKeys.privateKey,
  extensions: [
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
    { name: 'extKeyUsage', serverAuth: true },
    {
      name: 'subjectAltName',
      altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }]
    }
  ]
});

console.log('3. Generating Partner Client Certificate (for 2-Way SSL / QWAC)...');
const clientKeys = createKeyPair();
const clientCertificate = createCertificate({
  keys: clientKeys,
  subject: subject('Partner-FinTech', 'partner-tpp-01'),
  issuer: caSubject,
  issuerKey: caKeys.privateKey,
  extensions: [
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
    { name: 'extKeyUsage', clientAuth: true }
  ]
});

console.log('4. Generating Partner Message-Signing Key Pair (for JWS / XMLDSig / QSEAL)...');
const signingKeys = createKeyPair();

const files = {
  'ca.crt': forge.pki.certificateToPem(caCertificate),
  'ca.key': forge.pki.privateKeyToPem(caKeys.privateKey),
  'server.crt': forge.pki.certificateToPem(serverCertificate),
  'server.key': forge.pki.privateKeyToPem(serverKeys.privateKey),
  'client.crt': forge.pki.certificateToPem(clientCertificate),
  'client.key': forge.pki.privateKeyToPem(clientKeys.privateKey),
  'signing-private.pem': forge.pki.privateKeyToPem(signingKeys.privateKey),
  'signing-public.pem': forge.pki.publicKeyToPem(signingKeys.publicKey)
};

for (const [fileName, contents] of Object.entries(files)) {
  fs.writeFileSync(path.join(certsDir, fileName), contents);
}

console.log(`Certificates generated in ${certsDir}`);
