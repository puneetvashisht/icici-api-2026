# Module 8: Unit Testing, Test Scenarios, Deployment Techniques, Best Practices & Analytics

**Duration:** 1.5 Hours  
**Day:** Day 2 — Session 4  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Write isolated **Unit Tests** and **Express Route Integration Tests** (with dependency mocking).
- Design systematic **Test Scenarios** using Boundary Value Analysis, Equivalence Partitioning, Idempotency, Resilience, and Security matrices.
- Implement **Zero-Downtime API Deployment Techniques** (Blue-Green, Canary, Rolling Updates, Feature Flags, Expand-and-Contract).
- Apply production-grade API engineering best practices and track actionable API Analytics.

---

## 1. Unit Testing, Integration Testing & Creation of Test Scenarios (35 mins)

### 1.1 The Microservices Testing Pyramid

```text
           /\
          /  \      E2E / UI Tests (Few, slow, high confidence)
         /----\
        /      \    Integration & Contract Tests (Express routes, Pact, Testcontainers)
       /--------\
      /          \  Unit Tests (Many, fast, isolated, milliseconds)
     /____________\
```

### 1.2 Practical Unit Testing & Mocking in Express (`node:test`)

**Design Rule for Testability:** Always separate `createApp()` (Express routes + middleware) from `app.listen(PORT)` (`server.js`). That lets tests spin up Express on an ephemeral port (`app.listen(0)`) in milliseconds without port collisions!

#### Example 1: Pure Unit Test (AAA Pattern: Arrange-Act-Assert)
```javascript
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { BankingService } = require('./banking-service');

it('prevents overdraft with 422 INSUFFICIENT_FUNDS', () => {
  // Arrange
  const svc = new BankingService();

  // Act & Assert
  assert.throws(
    () => svc.transferFunds({ fromAccountId: 'ACC-1003', toAccountId: 'ACC-1001', amount: 99999 }),
    (err) => err.status === 422 && err.code === 'INSUFFICIENT_FUNDS'
  );
});
```

#### Example 2: Mocking a Downstream Microservice Call (`mock.fn`)
When testing `payment-service` without booting `account-service`, inject or mock the HTTP client:
```javascript
const { it, mock } = require('node:test');
const assert = require('node:assert/strict');

it('returns 503 when downstream Account Service times out', async () => {
  const mockDiscoverAndDebit = mock.fn(async () => {
    throw new Error('The operation was aborted due to timeout');
  });

  await assert.rejects(
    () => mockDiscoverAndDebit('ACC-1001', 500),
    /timeout/
  );
  assert.equal(mockDiscoverAndDebit.mock.callCount(), 1);
});
```
> **Runnable Test Suites in This Repo:**
> - `demos/01-basic-api/test/api.test.js` (Unit + Express Integration tests)
> - `demos/06-polyglot-microservices/test/polyglot.test.js` (Multi-service Discovery + Gateway tests)
> - `demos/07-mtls-and-signing/test/mtls-signing.test.js` (mTLS + JWS + XMLDSig tests)
> - `demos/08-auth-security/test/auth-security.test.js` (BOLA, API Key, JWT Reuse, OAuth2 PKCE tests)

### 1.3 Systematic Creation of Test Scenarios

Good QA & engineering teams design scenarios using five structured techniques:
1. **Equivalence Partitioning:** Group inputs that behave identically (e.g., valid `INR` vs unsupported `JPY`).
2. **Boundary Value Analysis (BVA):** Test exact edges (`amount = 0`, `0.01`, `1000000`, `1000000.01`).
3. **State / Idempotency & Concurrency:** Duplicate retries with same `Idempotency-Key`; two simultaneous debits racing for the last ₹1,000.
4. **Resilience / Chaos Scenarios:** Downstream service returns `503` or times out after `2000ms`; verify circuit breaker or clean `503` fallback (never unhandled `500` crash).
5. **Security / Negative Scenarios:** Missing JWT (`401`), valid JWT accessing another user's account (`403` BOLA), tampered JWS signature (`401`), mass-assignment extra JSON field ignored.

#### Practical Test Scenario Matrix (`POST /api/transfers`)

| ID | Category | Given / Precondition | When / Action | Then / Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **TS-01** | Positive | `ACC-1001` has ₹50,000 | Transfer ₹2,500 to `ACC-1002` with `Idempotency-Key: k1` | `201 Created`, `ACC-1001` = ₹47,500, `ACC-1002` = ₹122,500 |
| **TS-02** | Boundary (Lower) | `ACC-1001` has ₹50,000 | Transfer `amount: 0` or `-5` | `400 VALIDATION_ERROR`; balances unchanged |
| **TS-03** | Boundary (Upper) | Max limit is ₹1,000,000 | Transfer `amount: 1000000.01` | `400 VALIDATION_ERROR` |
| **TS-04** | Business Rule | `ACC-1003` has ₹1,500 | Transfer ₹2,000 | `422 INSUFFICIENT_FUNDS` |
| **TS-05** | Idempotency | `k1` already succeeded | Retry exact same `POST` with `Idempotency-Key: k1` | `200 OK`, `idempotentReplay: true`, same `transactionId`, **no double debit** |
| **TS-06** | Resilience | `ACCOUNT-SERVICE` is down | `POST /payments` via API Gateway | `503 Service Unavailable` within timeout budget (`<= 2s`) |
| **TS-07** | Security (BOLA) | Authenticated as `user-aarav` | Read `GET /sec/accounts/102` (owned by `user-priya`) | `403 FORBIDDEN` |
| **TS-08** | Security (Signing) | Valid mTLS cert, body modified | Send modified JSON with original `x-jws-signature` | `401 INVALID_JWS_SIGNATURE` |

---

## 2. Practical API Deployment Techniques (25 mins)

Never take an API offline during business hours to deploy a new version.

### 2.1 Strategy Comparison & Concrete Config Examples

#### A. Blue-Green Deployment (Instant Cutover & Rollback)
Maintain two identical environments: **Blue (`v1` live)** and **Green (`v2` staged & smoke-tested)**. Flip traffic atomically:
- **Azure App Service Slots (`Standard S1+`):**
  ```bash
  # Deploy v2 to 'staging' slot, test it at https://icici-api-staging.azurewebsites.net
  az webapp deployment slot swap \
    --resource-group rg-icici-api \
    --name icici-banking-api \
    --slot staging \
    --target-slot production
  # Instant rollback: run the exact same swap command again!
  ```
- **Nginx Upstream Switch:** Point `upstream api_backend` from `127.0.0.1:3001` (Blue) to `127.0.0.1:3002` (Green) and run `sudo nginx -s reload` (zero dropped connections).

#### B. Canary Release (Progressive Risk Reduction)
Route a small percentage (e.g., **5% → 25% → 100%**) of live traffic to `v2` while watching error rates and `p99` latency:
```nginx
# Nginx Split-Clients Canary Routing (90% v1, 10% v2)
split_clients "${remote_addr}${request_id}" $api_upstream {
    10%     http://127.0.0.1:3002; # v2 Canary
    *       http://127.0.0.1:3001; # v1 Stable
}
```
*(In Spring Cloud Gateway, use `Weight` predicate: `- Weight=payments-group, 90` vs `10`.)*

#### C. Rolling Update + Readiness Probes (Zero-Infra-Overhead)
Kubernetes replaces pods gradually (`maxSurge: 1`, `maxUnavailable: 0`) only after `/api/health/ready` returns `200 OK`:
```yaml
readinessProbe:
  httpGet:
    path: /api/health/ready
    port: 3001
  initialDelaySeconds: 5
  periodSeconds: 5
```

#### D. Feature Flags (Decouple Deployment from Release)
Deploy `v2` code to production dark, then enable for internal testers or % of users via config/header without redeploying (see `featureFlags.instantAuditTag` in `demos/01-basic-api/src/app.js`).

#### E. Shadow / Dark Launch
Mirror live production requests asynchronously to `v2` and compare outputs/latency in logs while still returning `v1`'s response to the customer.

### 2.2 Zero-Downtime Schema & Contract Rule: **Expand and Contract**
Because `v1` and `v2` run **side-by-side** during Blue-Green, Canary, and Rolling updates:
1. **Expand:** Add new nullable DB column / optional JSON field (`accountHolderName` alongside legacy `holderName`).
2. **Migrate:** Deploy `v2` writing both fields; backfill existing rows.
3. **Contract:** Only after `v1` has 0 traffic, drop the legacy `holderName` column/field in a future release.

---

## 3. Programming Best Practices for Express APIs & Microservices (15 mins)

1. **Idempotency Keys:** Require `Idempotency-Key` on payment/mutation `POST` APIs (`demos/01-basic-api`).
2. **Standardized Error Responses (RFC 9457 Problem Details):**
   ```json
   {
     "type": "https://api.bank.example/errors/insufficient-funds",
     "title": "Insufficient Funds",
     "status": 422,
     "detail": "Account ACC-1001 has balance 1500 INR, required 2500 INR.",
     "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
   }
   ```
3. **Timeouts, Retries with Exponential Backoff + Jitter, & Circuit Breakers:** Always pass `AbortSignal.timeout(ms)` on downstream `fetch()` calls; avoid retry storms using jitter.
4. **Correlation IDs & Structured Logging:** Propagate `X-Correlation-ID` across every Express middleware and downstream service; **mask PII** (PAN, OTP, `Authorization` headers) before logging!
5. **Strict Pagination & Payload Limits:** Always cap `limit` (`max=100`) and enforce `express.json({ limit: '16kb' })`.
6. **Backward-Compatible Versioning:** Announce retirement with `Deprecation` and `Sunset` HTTP headers.

---

## 4. API Analytics (15 mins)

### 4.1 Operational Metrics (The Four Golden Signals)
1. **Latency:** Track `p50`, `p95`, and `p99` (averages hide tail spikes!).
2. **Traffic:** Requests per second (RPS), peak hours, partner breakdown.
3. **Errors:** `4xx` (client/validation/auth errors) vs. `5xx` (server failures).
4. **Saturation:** CPU, Node.js event-loop lag, DB connection pool usage, queue depth.

### 4.2 Product & Security API Analytics
- **Adoption Funnel:** Active developer apps, **Time to First Hello World (TTFHW)**, sandbox-to-production conversion.
- **SLA / SLO / Error Budget:** e.g., *99.95% availability & p99 < 250ms over 30 days*.
- **Security Anomalies:** Spikes in `401`/`403` (credential stuffing or BOLA scanning) and `429` rate-limit hits.

---

## Key Takeaways & Checkpoint Questions
1. Why should `createApp()` be separated from `app.listen()` in Express microservices?
2. Given `POST /api/transfers` with max limit ₹1,000,000, what Boundary Value inputs would you test?
3. How does the Expand-and-Contract pattern prevent outages during a Blue-Green or Canary deployment?
