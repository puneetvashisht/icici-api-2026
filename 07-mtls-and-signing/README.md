# Demo 07: Two-Way SSL (mTLS) & Digital Signing (XML & JSON)

## 1. Install Dependencies & Generate Local CA + Server + Client Certificates
Certificate generation uses Node.js and does not require Bash, WSL, or a separate OpenSSL installation.

```bash
npm install
npm run certs
```
Generated files in `certs/`:
- `ca.crt` / `ca.key`: Root Certificate Authority (Truststore)
- `server.crt` / `server.key`: Server Identity (`CN=localhost`)
- `client.crt` / `client.key`: Partner Client Identity (`CN=partner-tpp-01`)
- `signing-private.pem` / `signing-public.pem`: Partner Signing Keys (JWS / XMLDSig)

## 2. Run Express mTLS Server & Client Demo
```bash
# Terminal 1
npm start

# Terminal 2
npm run demo
```

## 3. Run Automated mTLS + JWS + XMLDSig Tests
```bash
npm test
```

## 4. Test mTLS Manually with `curl`
```bash
curl --cacert certs/ca.crt --cert certs/client.crt --key certs/client.key \
  https://localhost:8443/api/mtls/whoami
```
