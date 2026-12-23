# Module 6: API Threats, Cryptography (Hashing & Encryption) & Validation

**Duration:** 2 Hours (incl. Demo)  
**Day:** Day 2 — Session 2  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Identify major API threats using the OWASP API Security Top 10 and apply practical mitigations.
- Contrast Hashing vs. Encryption and select the right primitive for passwords, integrity checks, and sensitive data.
- Explain and apply Symmetric Encryption vs. Asymmetric Encryption in APIs (including hybrid encryption).
- Implement strict Input Parameter Validation to prevent injection and mass-assignment attacks.
- Build and test an API demonstrating Hashing, AES-256-GCM Encryption, and RSA Digital Signing (Live Demo).

---

## 1. Understanding Potential Threats for APIs (OWASP API Security Top 10) (30 mins)

APIs expose application logic and data structures directly, making them prime targets for automated attacks.

| Threat (OWASP API Top 10) | Banking Example | Primary Defense |
| :--- | :--- | :--- |
| **API1: Broken Object Level Authorization (BOLA / IDOR)** | User changes `/accounts/ACC-1001` to `/accounts/ACC-1002` and views another customer's balance. | Verify `account.ownerId === token.sub` on **every** endpoint/query. |
| **API2: Broken Authentication** | Weak passwords, credential stuffing, accepting `alg: none` JWTs, missing token expiry. | MFA/SCA, rate-limiting login, strict JWT signature/issuer/audience checks. |
| **API3: Broken Object Property Level Auth (Mass Assignment / Excessive Data)** | `PATCH /profile` accepts `{"role": "ADMIN", "kycVerified": true}` or `GET /user` leaks `passwordHash`. | Explicit DTO allowlists for input & output serialization. |
| **API4: Unrestricted Resource Consumption** | Attacker requests `?limit=10000000` or floods OTP SMS endpoint causing DoS & cloud bill spikes. | Rate limiting, pagination caps (`max=100`), payload size limits, timeouts. |
| **API5: Broken Function Level Authorization (BFLA)** | Normal retail user calls `POST /api/admin/freeze-account`. | Enforce role/scope policies centrally at gateway & service level. |
| **API6: Unrestricted Access to Sensitive Business Flows** | Bots buy all limited offers or spam fund-transfer APIs. | Captcha/device risk scoring, velocity checks, idempotency keys. |
| **API7: Server-Side Request Forgery (SSRF)** | Webhook URL `http://169.254.169.254/latest/meta-data` fetches cloud credentials. | Validate/allowlist outbound URLs, block private/link-local IP ranges. |
| **API8: Security Misconfiguration** | `Access-Control-Allow-Origin: *` with credentials, stack traces leaked in 500 errors, TLS 1.0 enabled. | Harden headers, disable debug errors in prod, enforce TLS 1.2/1.3. |
| **API9: Improper Inventory Management** | Forgotten `/v1/beta/debug` endpoint left exposed without auth. | API catalog, gateway discovery, automated retirement of deprecated versions. |
| **API10: Unsafe Consumption of APIs** | Trusting a 3rd-party webhook payload without validating schema or signature. | Validate, sanitize, and verify signatures on third-party API responses too. |

---

## 2. Encryption vs. Hashing (20 mins)

| Dimension | Hashing | Encryption |
| :--- | :--- | :--- |
| **Reversibility** | **One-way (Irreversible)** — cannot recover original input from digest. | **Two-way (Reversible)** — ciphertext can be decrypted back to plaintext with a key. |
| **Key Usage** | Keyless (SHA-256) or Keyed MAC (HMAC-SHA256). | Requires an Encryption Key (and often Decryption Key). |
| **Primary Goal** | **Integrity & Verification** (file checksums, password verification, digital signatures). | **Confidentiality** (hiding sensitive data in transit or at rest). |
| **Common Algorithms** | Integrity: `SHA-256`, `SHA-512` (fast)<br>Passwords: `Argon2id`, `bcrypt`, `scrypt`, `PBKDF2` (deliberately slow + unique **Salt**) | Symmetric: `AES-256-GCM`, `ChaCha20-Poly1305`<br>Asymmetric: `RSA-OAEP`, `ECDH` |

> **Critical Rule:** Never use plain `MD5`, `SHA-1`, or unsalted `SHA-256` to store user passwords! Always use a slow adaptive password hashing algorithm (`Argon2id`, `bcrypt`, or `scrypt`) with a unique random **salt** per user.

---

## 3. Symmetric vs. Asymmetric Encryption & API Encryption/Decryption (25 mins)

### 3.1 Symmetric vs. Asymmetric Encryption

| Feature | Symmetric Encryption | Asymmetric Encryption (Public-Key) |
| :--- | :--- | :--- |
| **Keys Used** | **Same secret key** encrypts and decrypts. | **Key pair:** Public Key encrypts (or verifies sig); Private Key decrypts (or signs). |
| **Speed** | **Very fast** (hardware-accelerated AES-NI; handles MBs/GBs easily). | **Slow** (100–1000x slower; limited to small payloads like keys/hashes). |
| **Key Distribution** | Harder — both parties must securely share the secret key beforehand. | Easier — Public Key can be shared openly (via Cert/JWKS); Private Key never leaves owner. |
| **Algorithms** | `AES-256-GCM` (authenticated encryption — provides confidentiality + integrity tag!), `ChaCha20-Poly1305` | `RSA` (2048/4096-bit), `ECC` (`P-256`, `Ed25519`, `X25519`) |
| **Typical API Use** | Bulk payload encryption, field-level PII encryption in DB, TLS session traffic. | Key exchange, Digital Signatures (JWS/JWT), TLS handshake, JWE key wrapping. |

### 3.2 Hybrid Encryption (How TLS & JWE Work in Practice)
Because Asymmetric crypto is slow and Symmetric crypto requires sharing a key, real-world banking APIs combine both (**Envelope / Hybrid Encryption**):
1. Sender generates a random one-time **Data Encryption Key (DEK)** (e.g., 256-bit AES key).
2. Sender encrypts the large JSON payload using **AES-256-GCM** with the DEK + random **IV/Nonce** (producing Ciphertext + Auth Tag).
3. Sender encrypts the **DEK** using the receiver's **RSA/EC Public Key** (Key Encapsulation).
4. Receiver decrypts the DEK with its **Private Key**, then decrypts the payload using AES-256-GCM!

### 3.3 Encryption & Decryption Layers in APIs
- **In Transit:** HTTPS / TLS 1.3 (protects network hops).
- **At Rest:** Transparent Data Encryption (TDE) in DB + KMS-managed keys.
- **Application / Field-Level Encryption:** Encrypting ultra-sensitive banking fields (PAN, Aadhaar, Card CVV/Token, Account PIN) before storing or transmitting across untrusted hops (e.g., **JWE — JSON Web Encryption**).

---

## 4. Input Parameter Validation (20 mins)

**Rule #1 of API Security:** *All input is untrusted* — URL path params, query strings, HTTP headers, cookies, and JSON bodies.

### Validation Checklist
1. **Strict Allowlisting over Denylisting:** Define exactly what is valid (`^[A-Z]{4}0[A-Z0-9]{6}$` for IFSC code) rather than trying to strip bad characters like `<script>` or `' OR 1=1`.
2. **Schema Validation:** Enforce types, min/max lengths, numeric bounds (`amount > 0 && amount <= 1000000`), enums (`currency in ['INR', 'USD', 'EUR']`), and reject unknown extra properties (`additionalProperties: false` to stop Mass Assignment).
3. **Content-Type Enforcement:** Reject requests without `Content-Type: application/json` (415 Unsupported Media Type) and limit body size (e.g., max 1 MB).
4. **Parameterized Queries (SQLi Prevention):** Always use prepared statements / ORM bindings—never string-concatenate user inputs into SQL/NoSQL queries.
5. **Safe Output Encoding & Error Hygiene:** Return generic validation error messages without leaking stack traces, SQL table names, or internal file paths.

---

## 5. Demo: Using Hashing & Encryption with an API (25 mins)

We have built a runnable Crypto API & Client demonstration in `demos/04-crypto-api/`.

### What the Demo Shows
1. **Password Hashing (`scrypt` + random 16-byte Salt)** and constant-time verification (`crypto.timingSafeEqual`).
2. **HMAC-SHA256 Payload Integrity** verification.
3. **Symmetric Encryption/Decryption (`AES-256-GCM`)** for sensitive banking PII (`panNumber` / `accountNumber`) with IV + Auth Tag.
4. **Asymmetric Hybrid Encryption & Signing (`RSA-2048` + `AES-256-GCM`)** simulating secure partner API exchange.

### Run the Express Crypto Demo
```bash
cd demos/04-crypto-api
npm install
npm test      # Automated Unit + Express Route tests
npm start     # Terminal 1: Express Crypto API (Port 3002)
npm run demo  # Terminal 2: Client running hashing, AES-256-GCM & RSA hybrid flow
```
*(For live Express defenses against OWASP API1 BOLA, API3 Mass Assignment, and API4 Rate Limiting, see `demos/08-auth-security/src/01-security-fundamentals.js`.)*

---

## Key Takeaways & Checkpoint Questions
1. How does BOLA (API1) differ from BFLA (API5), and why can't a static API Gateway role check prevent BOLA alone?
2. Why does AES-GCM require a unique IV/Nonce for every encryption operation?
3. Explain why hybrid encryption uses RSA/ECC for the key and AES for the data.
