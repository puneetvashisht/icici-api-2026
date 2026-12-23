# Module 4: Introduction to APIs, REST Architecture, API Lifecycle & Web UI

**Duration:** 2 Hours (incl. Demo)  
**Day:** Day 1 — Session 4  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Explain REST principles, HTTP methods, status codes, and REST architectural constraints.
- Compare SOAP and REST and identify where each fits.
- Describe JavaScript APIs (Browser Web APIs & Fetch) and how frontend languages communicate with APIs.
- Outline every stage of the end-to-end API Lifecycle.
- Build and run a Web Application with a UI making live API calls (Live Demo).

---

## 1. Introduction to APIs & REST API (30 mins)

An **API (Application Programming Interface)** is a formal contract defining how two software components communicate.

### 1.1 REST (Representational State Transfer)
Coined by Roy Fielding (2000), REST is an architectural style built around **resources** identified by URIs and manipulated via standard HTTP methods.

#### HTTP Methods & Semantics
| Method | Purpose | Safe? | Idempotent? | Example Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | Retrieve resource(s) | Yes | Yes | `GET /api/accounts/ACC-1001` |
| `POST` | Create a resource / trigger action | No | No* | `POST /api/transfers` |
| `PUT` | Full replacement of a resource | No | Yes | `PUT /api/accounts/ACC-1001` |
| `PATCH` | Partial update of a resource | No | No/Yes | `PATCH /api/accounts/ACC-1001` |
| `DELETE` | Remove a resource | No | Yes | `DELETE /api/beneficiaries/BEN-9` |

*\*Note: `POST` can be made idempotent in banking APIs using an `Idempotency-Key` header.*

#### Essential HTTP Status Codes
- **2xx Success:** `200 OK`, `201 Created`, `202 Accepted` (async processing), `204 No Content`.
- **3xx Redirection:** `301 Moved Permanently`, `304 Not Modified` (caching).
- **4xx Client Errors:** `400 Bad Request`, `401 Unauthorized` (missing/invalid auth), `403 Forbidden` (insufficient permissions), `404 Not Found`, `409 Conflict` (duplicate/idempotency conflict), `422 Unprocessable Entity`, `429 Too Many Requests`.
- **5xx Server Errors:** `500 Internal Server Error`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout`.

### 1.2 REST Architectural Constraints
1. **Client-Server Separation:** UI concerns (rendering) stay decoupled from backend concerns (business logic & persistence).
2. **Statelessness:** Every request contains all context (auth token, parameters) needed to process it; the server stores no client session state in memory.
3. **Cacheability:** Responses declare whether they can be cached (`Cache-Control`, `ETag`) to improve speed and reduce server load.
4. **Uniform Interface:** Resource identification via URIs, manipulation via representations (JSON), self-descriptive messages, and HATEOAS (hypermedia links).
5. **Layered System:** Clients cannot tell whether they are talking directly to the origin server or via CDN/WAF/API Gateway.
6. **Code-on-Demand (Optional):** Server may send executable code (e.g., JavaScript) to the client.

---

## 2. SOAP vs. REST (20 mins)

| Feature | SOAP (Simple Object Access Protocol) | REST (Representational State Transfer) |
| :--- | :--- | :--- |
| **Nature** | Strict **Protocol** (W3C standard) | Architectural **Style** over HTTP |
| **Data Format** | XML only (Envelope, Header, Body) | JSON (most common), XML, Plain Text, Binary |
| **Contract** | WSDL (XML Schema) | OpenAPI (Swagger) YAML/JSON |
| **Transport** | HTTP, SMTP, JMS, TCP | HTTP / HTTPS |
| **Security** | WS-Security (message-level built-in) | HTTPS/TLS + OAuth2/JWT/JWS |
| **Caching** | Poor (mostly `POST` requests) | Native HTTP caching for `GET` |
| **Payload Size** | Heavy XML tags (higher bandwidth) | Lightweight JSON (mobile/web friendly) |
| **Best Fit** | Legacy enterprise, core banking mainframes, strict ACID/WS-* contracts | Web/mobile apps, cloud-native microservices, Open Banking |

---

## 3. API Life Cycle (20 mins)

An API is a **managed product**, not a one-off endpoint.

```text
  1. Plan & Design  --->  2. Develop & Mock  --->  3. Test & Verify
       ^                                                  |
       |                                                  v
  7. Retire / Deprecate <--- 6. Monitor & Analyze <--- 4. Secure & 5. Publish
```

1. **Plan & Design (API-First / Design-First):** Define domain model and write an OpenAPI 3.1 spec *before* coding; review with UI/partner teams.
2. **Develop & Mock:** Generate mock servers so UI teams work in parallel while backend builds business logic.
3. **Test & Verify:** Unit, integration, contract, security, and load testing (Postman, automated CI).
4. **Secure:** Apply TLS/mTLS, OAuth2/JWT, rate limiting, input validation.
5. **Deploy & Publish:** Push through CI/CD, expose via API Gateway & Developer Portal.
6. **Monitor & Analyze:** Track latency, error rates, SLA compliance, and consumer adoption.
7. **Version, Deprecate & Retire:** Introduce breaking changes via `/v2/` or headers, announce sunset dates (`Deprecation` / `Sunset` headers), migrate consumers, and retire `/v1/`.

---

## 4. JavaScript APIs, Web Programming & Languages for Creating UI (25 mins)

### 4.1 What Does "JavaScript API" Mean?
1. **Browser Web APIs:** Built into browsers so JS can interact with the environment:
   - **Fetch API (`fetch()`):** Modern Promise-based HTTP client for calling REST APIs.
   - **DOM API:** `document.querySelector()`, event listeners, updating HTML dynamically.
   - **Web Storage API:** `localStorage` / `sessionStorage` (note: avoid storing sensitive tokens in `localStorage` when `HttpOnly` cookies are safer!).
   - **WebSockets / SSE / Geolocation / Web Crypto API.**
2. **Node.js APIs:** Server-side JS APIs (`http`, `fs`, `crypto`, Express/Fastify) for building backend services and BFFs.

### 4.2 Calling a REST API from JavaScript (`async/await`)
```javascript
async function loadAccounts() {
  const response = await fetch('http://localhost:3001/api/accounts', {
    headers: { 'Accept': 'application/json' }
  });
  if (!response.ok) {
    throw new Error(`HTTP error ${response.status}`);
  }
  const data = await response.json();
  return data;
}
```

### 4.3 Web Programming & Languages for Creating UI
| Technology / Layer | Role in Modern Web UI |
| :--- | :--- |
| **HTML5** | Semantic structure of the page (`<header>`, `<form>`, `<table>`, accessibility ARIA attributes). |
| **CSS3** | Layout (Flexbox, Grid), styling, responsive design, themes (or Tailwind CSS / Bootstrap). |
| **JavaScript (ES6+) / TypeScript** | Interactivity, state management, API integration, client-side validation. **TypeScript** adds static typing—strongly preferred in enterprise banking UIs. |
| **SPA Frameworks** | **React**, **Angular**, **Vue.js** — component-based UIs communicating with backend REST APIs via JSON. |
| **SSR / Meta-Frameworks** | **Next.js**, **Angular SSR** — faster first paint and SEO by rendering initial HTML on the server. |

---

## 5. Demo: Create a Web Application with Basic UI and API Calls (25 mins)

We have created a full working Web Application in `demos/02-web-app-ui/` that connects a responsive Banking Dashboard UI (HTML5 + CSS3 + Vanilla JS `fetch`) to our REST API (`demos/01-basic-api/`).

### Features Demonstrated
- Live account balance cards fetched via `GET /api/accounts`
- Interactive **Fund Transfer Form** calling `POST /api/transfers` with client + server validation
- **Create Account Form** calling `POST /api/accounts`
- Real-time HTTP Request/Response Inspector panel directly in the UI so learners see the exact JSON payloads and HTTP status codes!

### Run the Demo
```bash
# Terminal 1: Start the Express REST API (port 3001)
cd demos/01-basic-api
npm install && npm start

# Terminal 2: Start the Express Web UI server (port 3000)
cd demos/02-web-app-ui
npm install && npm start
```
Open **http://localhost:3000** in your browser.

---

## Key Takeaways & Checkpoint Questions
1. Why is `PUT` idempotent while `POST` is not, and how do banks make payment `POST` requests safe from double-charges?
2. List two scenarios where SOAP might still exist in an enterprise bank and why new channels prefer REST.
3. Why should API contracts (OpenAPI) be designed *before* writing UI or backend code?
