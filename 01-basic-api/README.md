# Demo 01: Basic Banking Express REST API & Unit/Integration Tests

## Install & Run
```bash
npm install
npm start
```
Endpoints exposed on `http://localhost:3001`:
- `GET /api/health` & `GET /api/health/ready`
- `GET /api/auth-check` (Basic Auth: `icici_dev` / `openbanking123`)
- `GET /api/accounts` & `GET /api/accounts/:id`
- `POST /api/accounts`
- `GET /api/transfers` & `POST /api/transfers` (supports `Idempotency-Key` header)

## Run Unit & Express Integration Tests (Module 8)
```bash
npm test
```

## Two-Way SSL (mTLS) & XML/JSON Digital Signing Demo
See the dedicated Express mTLS + Signing demo in [`../07-mtls-and-signing/`](../07-mtls-and-signing/README.md) (and standalone signing script [`signing-demo.js`](./signing-demo.js)).
