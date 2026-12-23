# Module 5: UI-API Interaction, Postman Testing, Auth & Open Banking (PSD2)

**Duration:** 2 Hours (incl. Demo)  
**Day:** Day 2 — Session 1  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Trace end-to-end UI-to-API interactions including CORS, headers, payloads, and error handling.
- Build, parameterize, and automate API tests in Postman.
- Distinguish clearly between Authentication and Authorization, and compare Basic Auth, API Keys, and OAuth 2.0 / JWT.
- Explain PSD2 and Open Banking security requirements (SCA, FAPI, mTLS/QWAC, QSEAL, consent flows).

---

## 1. Interaction of API with UI (20 mins)

### 1.1 Request/Response Lifecycle from Browser to API
1. **User Action:** User clicks "Transfer Funds" in the browser UI.
2. **Client Validation:** UI checks non-empty fields and positive amounts (UX convenience—*never* a security boundary!).
3. **CORS Preflight (`OPTIONS`):** When UI (`http://localhost:3000`) calls an API on another origin (`http://localhost:3001`), the browser automatically sends an `OPTIONS` preflight checking `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers`.
4. **Actual HTTP Request:** Browser sends `POST /api/transfers` with `Authorization`, `Content-Type: application/json`, and `Idempotency-Key`.
5. **API Processing & Response:** Server validates auth, inputs, and business rules; returns JSON + HTTP status (`201 Created` or `4xx`/`5xx`).
6. **UI State Update:** UI disables loading spinner, renders success receipt or user-friendly error banner.

### 1.2 UI-API Integration Best Practices
- Use **timeouts** and **loading/disabled submit buttons** to prevent double-clicks on payments.
- Never trust client-side validation alone; always enforce business rules server-side.
- Handle pagination (`?page=1&limit=20`), sorting, and standardized error payloads gracefully.
- Protect browser sessions: prefer `HttpOnly; Secure; SameSite=Strict` cookies or BFF pattern over exposing long-lived refresh tokens in `localStorage`.

---

## 2. Postman Testing (25 mins)

**Postman** is the industry-standard API development and testing workspace.

### Core Concepts
- **Collections:** Organized folders of API requests (e.g., *Health*, *Accounts*, *Transfers*, *Negative Tests*).
- **Environments & Variables:** Switch seamlessly between `Local`, `QA`, `UAT`, and `Prod` using `{{baseUrl}}`, `{{authToken}}`, `{{accountId}}`.
- **Pre-request Scripts (JavaScript):** Run before sending a request—e.g., generate dynamic timestamps, `Idempotency-Key` UUIDs, or HMAC/JWS signatures.
- **Test Scripts (`pm.test`):** Automated assertions run after response arrives:
  ```javascript
  pm.test("Status code is 201 Created", function () {
      pm.response.to.have.status(201);
  });

  pm.test("Response has transactionId and debited balance", function () {
      const json = pm.response.json();
      pm.expect(json).to.have.property("transactionId");
      pm.expect(json.status).to.eql("COMPLETED");
      pm.environment.set("lastTxId", json.transactionId);
  });
  ```
- **Collection Runner & Newman CLI:** Execute entire test suites in sequence or inside CI/CD pipelines (`newman run collection.json -e local.env.json`).

---

## 3. Authentication vs. Authorization & API Security (30 mins)

### 3.1 Authentication (AuthN) vs. Authorization (AuthZ)

| Aspect | Authentication (AuthN) | Authorization (AuthZ) |
| :--- | :--- | :--- |
| **Question Answered** | **"Who are you?"** | **"What are you allowed to do?"** |
| **Timing** | Happens **first** | Happens **after** AuthN succeeds |
| **HTTP Failure Code** | `401 Unauthorized` | `403 Forbidden` |
| **Mechanisms** | Password + OTP, Client Certificate (mTLS), OAuth2/OIDC ID Token | RBAC (Roles), ABAC (Attributes), OAuth2 Scopes (`accounts:read`, `payments:write`), Ownership checks |

### 3.2 Practical Express API Authentication & Authorization Examples (`demos/08-auth-security/`)

Adapted from [`rest-api-dec-2026/day-2`](https://github.com/puneetvashisht/rest-api-dec-2026/tree/main/day-2), our Express suite in `demos/08-auth-security/` implements four progressive real-world patterns:

1. **Security Fundamentals (`/sec/*` — `01-security-fundamentals.js`):**
   - `401` (missing credential) vs `403` (wrong role `requireRole('admin')` or wrong owner `account.ownerId !== req.user.id` blocking **BOLA/IDOR**).
   - **Mass Assignment protection:** `PATCH /sec/accounts/:id` allowlists only `nickname` and ignores injected `balance` or `role` fields.
2. **Basic Auth & API Keys (`/auth/*` — `02-api-key-basic-auth.js`):**
   - **Basic Auth:** Sends `Authorization: Basic base64(username:password)` over HTTPS (remember: Base64 is **encoding, NOT encryption!**).
   - **API Keys:** Generated via `crypto.randomBytes(24)`, stored **only as SHA-256 hashes**, compared with `crypto.timingSafeEqual()`, scoped (`accounts:read`, `payments:write`), revocable, and **blocked in URL query strings** (`?apiKey=`).
3. **JWT + Refresh Token Rotation (`/auth/jwt/*` — `03-jwt-auth.js`):**
   - Short-lived Bearer Access JWT (`15m`) + `HttpOnly; SameSite=Strict` refresh cookie.
   - **Refresh Token Reuse Detection:** Replaying an already-rotated refresh token revokes the entire session family immediately (`REFRESH_TOKEN_REUSE_DETECTED`).
4. **OAuth 2.0 + OpenID Connect (`/oauth/*` — `04-oauth2-flows.js`):**
   - **Client Credentials Flow:** Machine-to-Machine (partner bank / ERP server calling APIs without a user browser).
   - **Authorization Code + PKCE (`S256`) + `state`:** User-delegated consent preventing authorization code interception and CSRF, enforcing scopes (`accounts:read`).

Run the Express Auth & Security suite + automated tests:
```bash
cd demos/08-auth-security
npm install
npm test    # Verifies BOLA, Mass Assignment, API Key scopes, JWT reuse detection, and OAuth2 PKCE
npm start   # Starts Express Auth suite on http://localhost:3004
```

---

## 4. PSD2 & Open Banking Security (25 mins)

**PSD2 (Revised Payment Services Directive)** and global **Open Banking** frameworks (UK Open Banking, EU PSD2, India Account Aggregator) enable regulated Third-Party Providers (**TPPs**) to access bank data or initiate payments **only with explicit customer consent**.

### 4.1 Key Roles
- **ASPSP:** Account Servicing Payment Service Provider (the Bank, e.g., ICICI).
- **AISP:** Account Information Service Provider (reads balances/transactions with consent).
- **PISP:** Payment Initiation Service Provider (initiates payments on user's behalf with consent).

### 4.2 Core Security Pillars (FAPI — Financial-grade API Profile)
1. **Strong Customer Authentication (SCA):** Requires **at least 2 independent factors** from:
   - *Knowledge:* Password / PIN
   - *Possession:* Registered mobile device / hardware token / SIM
   - *Inherence:* Fingerprint / Face ID
   - **Dynamic Linking:** For payments, the OTP/SCA prompt must explicitly bind to the exact **amount** and **payee**; changing either invalidates the authorization.
2. **eIDAS / Qualified Certificates (mTLS + Signing):**
   - **QWAC (Qualified Website Authentication Certificate):** Used for **2-Way TLS (mTLS)** transport authentication between TPP and Bank API Gateway.
   - **QSEAL (Qualified Electronic Seal):** Used for **JWS detached message signing** (`x-jws-signature`) to prove non-repudiation of consent/payment payloads.
3. **Sender-Constrained Tokens (OAuth 2.0 mTLS-bound `cnf` claim):** Even if an access token is stolen, it cannot be replayed without the matching mTLS client certificate!
4. **Consent Management & Least Privilege:** Scoped, time-bound, revocable customer consent tokens (`ConsentId`) rather than sharing bank login credentials (eliminating risky screen-scraping).

---

## 5. Demo: Using Postman to Test the API (20 mins)

We have created a full 5-folder Postman Collection (28 requests with automated `pm.test()` assertions and `prerequest` scripts) and Environment in `demos/03-postman/`:
- `ICICI-Microservices-API.postman_collection.json`
- `Local-Dev.postman_environment.json`
- `README.md` (includes mTLS client certificate setup in Postman Settings & Newman CLI usage)

### Walkthrough Steps
1. Start the Express servers you want to test (`demos/01-basic-api` on `:3001`, `demos/08-auth-security` on `:3004`, etc.).
2. Open Postman → **Import** both JSON files from `demos/03-postman/` and select the **Local Dev** environment.
3. Run **Folder 1 (`Basic Banking Express API`)** in order:
   - `1.1 Health Check` & `1.3 Basic Auth Check`
   - `1.4 List Accounts` → `1.5 Create Account` (saves `{{createdAccountId}}`) → `1.6 Get Created Account`
   - `1.7 Transfer Funds` (`prerequest` generates UUID `{{lastIdemKey}}`) → `1.8 Replay Same Transfer` (verifies `200 OK` idempotent replay!)
   - `1.9 Negative Test - Insufficient Balance` (verifies `422 INSUFFICIENT_FUNDS`)
4. Run **Folder 3 (`AuthN & AuthZ Suite`)** to demonstrate BOLA `403`, Mass Assignment protection, scoped `X-API-Key`, JWT Bearer login, and automated **OAuth 2.0 PKCE (`S256`)** via Postman's built-in `CryptoJS`.
5. Open **Collection Runner** (or Newman CLI) to execute all assertions automatically.

---

## Key Takeaways & Checkpoint Questions
1. Why is Base64 in `Authorization: Basic` not considered encryption?
2. What HTTP status code should an API return for an expired token vs. a valid token lacking `payments:write` scope?
3. How do QWAC, QSEAL, and Dynamic Linking work together in PSD2 Open Banking?
