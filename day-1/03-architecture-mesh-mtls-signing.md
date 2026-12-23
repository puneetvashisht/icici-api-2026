# Module 3: Microservice Architecture, Polyglot Spring Cloud/Node.js, Service Mesh, mTLS & Signing

**Duration:** 2 Hours (incl. Demos)  
**Day:** Day 1 — Session 3  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Describe core microservice infrastructure patterns: **Service Discovery**, **Cloud Config**, and **API Gateway** (with concrete Java Spring Cloud + Node.js Express examples).
- Evaluate **Spring Cloud-like frameworks for Node.js** and strategies for building **heterogeneous polyglot** microservices.
- Explain the strategic role of APIs and how a Service Mesh manages East-West traffic.
- Trace and run a **Two-Way SSL (mTLS)** handshake and **XML & JSON Digital Signing** in Express.
- Build and run an Express REST API application (Live Demo).

---

## 1. Understanding Microservice Architecture, Discovery, Config & Polyglot Integration (35 mins)

### 1.1 Core Infrastructure Pillars (Reference: `icici-training-2025/microservices`)

```text
  [Clients: Browser / Mobile / Partner]
                 |
                 v
  +-----------------------------------------+
  |   API Gateway (Port 8000)               |  <-- Routes /accounts/** -> lb://ACCOUNT-SERVICE
  +----+-------------------------------+----+      Routes /payments/** -> lb://PAYMENT-SERVICE
       |                               |
       v                               v
  +-------------------+         +--------------------+
  | Account Service   | <-----> | Payment Service    |  <-- Discovers Account Svc dynamically
  | (Java or Node.js) |  HTTP/  | (Node.js Express   |      (never hardcodes host:port!)
  +--------+----------+  Kafka  |  or Spring Boot)   |
           ^                    ^
           |                    |
   +-------+--------------------+--------+
   |  Service Registry (Eureka :8761)    |  <-- Registers UP instances & heartbeats
   |  Cloud Config Server (:8888 / Git)  |  <-- Centralizes env configs per profile
   +-------------------------------------+
```

1. **Service Discovery (`eureka-server-app`, port `8761`):** Services register their dynamic host/port on startup and send periodic heartbeats so callers use logical names (`lb://trip-app` or `ACCOUNT-SERVICE`) instead of brittle IP addresses.
2. **Centralized Cloud Config (`spring-cloud-config-server`, port `8888`):** Stores environment-specific configuration (`default`, `uat`, `prod`) in Git rather than scattering secrets/limits inside individual `.jar` or container images.
3. **API Gateway (`spring-api-gateway-app`, port `8000`):** Single North-South entry point performing path routing, discovery-backed load balancing (`lb://`), and cross-cutting security filters.

### 1.2 Is There a "Spring Cloud" Framework for Node.js for Heterogeneous Polyglot Microservices?

There is **no single official "Spring Cloud for Node.js"** umbrella package (because Spring Cloud is built on the JVM/Spring Boot). However, you can build **heterogeneous polyglot** microservices (Java + Node.js + Python) using three proven approaches:

| Approach | How It Works | Tools / Frameworks | Best Fit |
| :--- | :--- | :--- | :--- |
| **1. Bridge Node.js directly into Spring Cloud** | Node.js Express services register in **Spring Cloud Eureka** (`eureka-js-client`) and pull config from **Spring Cloud Config Server** over its plain HTTP JSON API (`GET http://localhost:8888/{app}/{profile}`). Spring Cloud Gateway routes `lb://my-node-app` seamlessly! | `express` + `eureka-js-client` + `fetch()` (see `icici-training-2025/microservices/node-app/connect.js` & `demos/06-polyglot-microservices`) | Existing **Spring Boot/Cloud** bank teams adding Node.js BFFs or specialized JS services. |
| **2. Native Node.js Microservices Frameworks** | Frameworks in the Node.js ecosystem offering Spring Boot/Cloud-style abstractions (DI, transports, discovery, circuit breakers, API gateway). | **NestJS** (`@nestjs/microservices` — closest to Spring Boot/Cloud in TypeScript) & **Moleculer** (built-in Discovery, Load Balancer, Circuit Breaker, API Gateway). | Pure Node.js/TypeScript teams wanting batteries-included microservices. |
| **3. Language-Agnostic Polyglot Sidecars (Modern Cloud-Native)** | Infrastructure runtime handles discovery, pub/sub, state, secrets, and mTLS uniformly beside Java, Node.js, Python, and Go containers. | **Dapr (Distributed Application Runtime)** or **Kubernetes + Istio Service Mesh**. | Multi-language cloud platforms on Kubernetes / Azure Container Apps. |

> **Hands-On Demo (`demos/06-polyglot-microservices`):**
> Run `npm install && npm test && npm run start:all` to see **Cloud Config + Service Registry + API Gateway + Account Service + Payment Service** in Express, and inspect `src/spring-cloud-node-bridge.js` to connect Express directly to Java Eureka (`8761`) and Spring Cloud Config (`8888`).

### 1.3 Future of Microservice Architecture
1. **Right-Sizing & Modular Monoliths:** Avoiding premature "nano-services".
2. **Sidecar-less / Ambient Service Mesh & eBPF:** Moving mTLS and telemetry from per-pod sidecars to kernel-level eBPF (Cilium) or Istio Ambient Mesh.
3. **Serverless & Scale-to-Zero Containers:** Azure Container Apps, AWS Lambda, Knative.
4. **Platform Engineering (IDPs) & AI-Native APIs:** Golden templates + OpenAPI/MCP-ready services.

---

## 2. Role of APIs & Introduction to Service Mesh (20 mins)

- **Role of APIs:** Contract-first decoupling between teams, North-South partner enablement (Open Banking, UPI), and East-West internal communication.
- **Service Mesh (Istio / Linkerd):** Infrastructure layer handling East-West traffic via **Data Plane** (Envoy proxies) and **Control Plane** (`istiod`):
  - Automatic mTLS certificate rotation between pods
  - Canary traffic splitting, retries, timeouts, and circuit breaking without changing business code
  - Zero-code distributed tracing & golden-signal metrics

---

## 3. Two-Way SSL Handshaking (Mutual TLS / mTLS) (25 mins)

In **1-Way TLS**, only the server proves its identity. In **2-Way SSL (mTLS)**, **both server and client** present X.509 certificates and prove possession of their private keys.

```text
Client (Partner / Service A)                  Server (Bank API / Service B)
       |--- 1. ClientHello ----------------------------->|
       |<-- 2. ServerHello + Server Cert ----------------|
       |<-- 3. CertificateRequest (asks for Client Cert)-|
  [Client verifies Server Cert against CA Truststore]    |
       |--- 4. Client Certificate ---------------------->|
       |--- 5. CertificateVerify (signed w/ Client Key)->|
       |                                    [Server verifies Client Cert
       |                                     against CA Truststore + CN/SAN]
       |<======== Encrypted Mutual Channel =============>|
```

- **Keystore:** Holds own Cert + Private Key (`server.crt`/`server.key` or `client.crt`/`client.key`).
- **Truststore:** Holds trusted Root/Intermediate CA Certs (`ca.crt`).
- **Express mTLS Implementation:**
  ```javascript
  https.createServer({
    key: fs.readFileSync('certs/server.key'),
    cert: fs.readFileSync('certs/server.crt'),
    ca: fs.readFileSync('certs/ca.crt'),
    requestCert: true,
    rejectUnauthorized: true
  }, app);
  ```

---

## 4. Digital Signing of API Requests (XML & JSON) (25 mins)

TLS only secures the **transport hop** (and terminates at the API Gateway/Load Balancer). **Digital Signing** provides **end-to-end payload integrity** and **non-repudiation** across hops.

### 4.1 JSON Digital Signature (Detached JWS — RFC 7515 / Open Banking `x-jws-signature`)
- Format: `Base64Url(Header)..Base64Url(Signature)` (payload is transmitted in HTTP body; `express.raw({ type: 'application/json' })` preserves exact wire bytes for hashing!).
- Signed using the sender's Private Key (`RS256` / `PS256`) and verified by the server using the sender's Public Key.

### 4.2 XML Digital Signature (Enveloped XMLDSig)
- Normalizes XML formatting via **Canonicalization (C14N)** so whitespace changes don't break hashes.
- Computes SHA-256 `DigestValue` of the payload, wraps it inside `<SignedInfo>`, and signs `<SignedInfo>` with RSA-SHA256 to produce `<SignatureValue>`.

> **Runnable Express mTLS + Signing Demo (`demos/07-mtls-and-signing/`):**
> ```bash
> cd demos/07-mtls-and-signing
> npm install
> npm run certs   # Generates CA, Server cert, Client cert, and Signing keys
> npm test        # Runs automated mTLS + JSON Detached JWS + XMLDSig tests!
> npm start       # Terminal 1: Express HTTPS mTLS server (:8443)
> npm run demo    # Terminal 2: Client tests valid & tampered JSON/XML requests
> ```

---

## 5. Demo: Create a Basic Express API Application (15 mins)

See `demos/01-basic-api/` — converted to **Express** (`src/app.js` + `src/server.js` + `helmet` + `cors`):
```bash
cd demos/01-basic-api
npm install
npm start
```
Test endpoints:
- `GET http://localhost:3001/api/health`
- `GET http://localhost:3001/api/accounts`
- `POST http://localhost:3001/api/transfers` (with `Idempotency-Key` header)
