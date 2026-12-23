# Module 2: Microservices Interaction Patterns & REST vs. RPC

**Duration:** 1 Hour  
**Day:** Day 1 — Session 2  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Classify and select appropriate synchronous and asynchronous microservice interaction patterns.
- Compare REST and RPC (gRPC) across coupling, performance, contracts, and tooling.
- Justify why REST is typically the best starting point for request/response integration.

---

## 1. Interaction Patterns Between Microservices (30 mins)

Microservice communication spans two primary axes:
- **Communication Style:** Synchronous (caller blocks/waits) vs. Asynchronous (non-blocking).
- **Cardinality:** One-to-One (point-to-point) vs. One-to-Many (broadcast/pub-sub).

| Style \ Cardinality | One-to-One | One-to-Many |
| :--- | :--- | :--- |
| **Synchronous** | Request / Response (REST, gRPC, GraphQL) | *(Rare / anti-pattern over HTTP)* |
| **Asynchronous** | Point-to-Point Message Queue (Commands) | Publish / Subscribe (Domain Events) |

### 1.1 Pattern 1: Synchronous Request / Response (Service-to-Service)
The client sends a request over HTTP/REST or gRPC and waits for an immediate response.
- **Best for:** User-facing queries (e.g., *"Get Account Balance"*), immediate validation (*"Verify OTP"*).
- **Risk:** **Temporal coupling** — if Service B is down or slow, Service A stalls; long synchronous chains (`A -> B -> C -> D`) compound latency and reduce availability (`99.9%^4 = 99.6%`).

#### Practical Microservice-to-Microservice Example (from `icici-training-2025/microservices`)
In a real booking/banking flow, `payment-service` (or `trip-booking-app`) must never hardcode `http://localhost:9090`. Instead, it looks up `ACCOUNT-SERVICE` (`trip-app`) via Service Discovery and enforces a **timeout**:

* **Spring Boot (OpenFeign Declarative Client):**
  ```java
  @FeignClient(name = "trip-app") // Resolved via Eureka Service Discovery
  public interface TripService {
      @GetMapping("/api/trips/search/{title}")
      Trip getTripByTitle(@PathVariable String title);
  }
  ```
* **Node.js Express (Discovery Lookup + `AbortSignal.timeout`):**
  ```javascript
  const accountServiceUrl = await discoverServiceUrl(registryUrl, 'ACCOUNT-SERVICE');
  const res = await fetch(`${accountServiceUrl}/api/accounts/${fromAccountId}/debit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount }),
    signal: AbortSignal.timeout(2000) // Fail fast instead of hanging threads!
  });
  ```
> **Hands-on Demo:** Run `demos/06-polyglot-microservices` (`npm run start:all`) to see `API Gateway -> Payment Service -> Discovered Account Service` live in Express.

### 1.2 Pattern 2: Asynchronous Message Queues (Point-to-Point)
A producer places a command/message into a queue (RabbitMQ, Azure Service Bus, SQS); one consumer processes it.
- **Best for:** Offloading slow jobs (generating e-statements, KYC document OCR, batch settlements), leveling load spikes.
- **Benefits:** Temporal decoupling, built-in retry/Dead Letter Queues (DLQ), backpressure handling.

### 1.3 Pattern 3: Publish / Subscribe (Event-Driven Architecture)
A service publishes an immutable **Domain Event** (e.g., `PaymentCompleted`, `AccountOpened`) to a topic/broker (Kafka, Azure Event Hubs). Zero or more downstream services subscribe independently.
- **Best for:** Broadcasting state changes across domains (*Payment Service* emits `TransferCompleted` → *Notification Service* sends SMS, *Fraud Service* updates risk score, *Analytics Service* logs metrics).
- **Benefits:** High extensibility (add new subscribers without modifying the publisher).

### 1.4 Pattern 4: API Composition / Aggregator / BFF (Backend for Frontend)
When a UI screen needs data from multiple microservices (Account + Recent Transactions + Credit Offers), an Aggregator or BFF calls services in parallel and combines the response.
- **Alternative:** **CQRS** materialized view updated via async events when joins across many records are required.

### 1.5 Pattern 5: Saga Pattern (Distributed Transactions)
Replaces distributed 2-Phase Commit (2PC) with a sequence of local transactions + compensating actions on failure:
- **Choreography Saga:** Services react to events (`OrderCreated` → `FundsReserved` → `PaymentSettled`; if step 3 fails, emit `PaymentFailed` → `ReleaseFunds`). Best for simple flows (2–4 steps).
- **Orchestration Saga:** A central Saga Orchestrator explicitly commands each participant and executes compensating transactions on rollback. Best for complex multi-step banking workflows (Loan Disbursal).

---

## 2. Trade-offs Between REST and RPC (15 mins)

**REST** models **resources** manipulated via standard HTTP verbs (`GET`, `POST`, `PUT`, `DELETE`).  
**RPC** (e.g., **gRPC**) models **remote procedure/method calls** (`paymentClient.AuthorizePayment(request)`), typically using **Protocol Buffers (Protobuf)** over **HTTP/2**.

| Dimension | REST (HTTP/1.1 or HTTP/2 + JSON) | RPC / gRPC (HTTP/2 + Protobuf) |
| :--- | :--- | :--- |
| **Mental Model** | Resource-oriented (Nouns: `/accounts/{id}`) | Action/Procedure-oriented (Verbs: `GetAccountBalance()`) |
| **Payload Format** | Text-based JSON (human-readable, larger payload) | Binary Protobuf (compact, ~5–10x smaller, fast serialization) |
| **Contract Definition** | Optional / OpenAPI (Swagger) YAML | Strict `.proto` IDL required; generates client & server stubs |
| **Coupling** | Looser coupling; evolves via additive fields & hypermedia/versioning | Tighter contract coupling; client & server share `.proto` schemas |
| **Performance** | Good for standard workloads; higher JSON parse overhead | Very high throughput, low latency, HTTP/2 multiplexing & streaming |
| **Browser Support** | Native in every browser (`fetch`) and curl | Requires `gRPC-Web` proxy for browsers |
| **Caching** | Built-in HTTP caching (`ETag`, `Cache-Control`, CDNs) | No native HTTP caching (`POST`-based transport) |
| **Debugging & Tooling** | Trivial (`curl`, Postman, browser DevTools) | Needs specialized tools (`grpcurl`, Postman gRPC, proto reflection) |
| **Streaming** | Limited (SSE / WebSockets needed separately) | Native bi-directional, client, and server streaming |

---

## 3. Why Consider REST as a Good Starting Point for Request/Response Integration (15 mins)

Even though gRPC shines for high-frequency internal microservice-to-microservice calls, **REST + JSON** remains the default starting point for most request/response integrations:

1. **Universal Interoperability:** Every language, platform, browser, mobile app, partner bank, and legacy integration tool speaks HTTP + JSON natively without generated binary stubs.
2. **Rich Ecosystem & Tooling:** OpenAPI/Swagger, Postman, API Gateways (Azure APIM, Kong, Apigee), WAFs, and proxies understand HTTP methods, headers, status codes, and JSON payloads out of the box.
3. **Human Readability & Faster Onboarding:** Developers can inspect payloads in logs, browser DevTools, or `curl` immediately—drastically speeding up debugging and partner onboarding.
4. **Built-in HTTP Semantics:** Leverage standardized status codes (`200`, `201`, `400`, `401`, `404`, `409`, `429`, `503`), idempotency (`GET`/`PUT`/`DELETE`), content negotiation, and HTTP caching (`ETag`, CDN).
5. **Looser Evolutionary Coupling:** Adding optional JSON fields rarely breaks well-written tolerant readers; external partners don't have to recompile `.proto` libraries on every minor release.
6. **Pragmatic Migration Path:** Start with REST at public/domain boundaries (East-West & North-South), measure latency/CPU bottlenecks, and adopt gRPC selectively only for hot internal service-to-service paths (e.g., real-time fraud scoring or streaming telemetry).

---

## Key Takeaways & Checkpoint Questions
1. Why is chaining 5 synchronous REST calls dangerous for reliability? How would you redesign it?
2. When would you choose gRPC over REST between two internal microservices?
3. Explain the difference between Saga Choreography and Saga Orchestration.
