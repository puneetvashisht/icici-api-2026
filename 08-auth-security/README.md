# Demo 08: Authentication & Authorization Examples (Express)

Adapted from [rest-api-dec-2026/day-2](https://github.com/puneetvashisht/rest-api-dec-2026/tree/main/day-2) for the ICICI Microservices & API training.

## Covered Flows
1. **Security Fundamentals (`/sec/*`):** AuthN (`401`) vs. AuthZ (`403`), BOLA/IDOR ownership check, Mass Assignment allowlist, RBAC, Rate Limiting, Helmet + CORS.
2. **Basic Auth & API Keys (`/auth/*`):** `Authorization: Basic`, SHA-256 hashed API Keys, `crypto.timingSafeEqual`, scopes, revocation.
3. **JWT + Refresh Rotation (`/auth/jwt/*`):** Short-lived Bearer JWT, `HttpOnly` refresh cookie, rotation with reuse detection.
4. **OAuth 2.0 (`/oauth/*`):** `client_credentials` (M2M) and `authorization_code` + **PKCE (`S256`)** + scope enforcement.

## Run Server & Tests
```bash
npm install
npm test
npm start
```
