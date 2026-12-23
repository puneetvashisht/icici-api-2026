# Module 7: API Management, Gateway, Monetization & Azure Deployment

**Duration:** 2 Hours (incl. Demo)  
**Day:** Day 2 — Session 3  

---

## Learning Objectives

By the end of this module, participants will be able to:
- Explain API Management principles and distinguish between an API Gateway and an API Proxy.
- Design API traffic management policies (rate limiting, throttling, quotas, spike arrest).
- Describe the role of a Developer Portal and API Productization & Monetization models.
- Deploy and manage a REST API on **Azure App Service** and an **Azure Virtual Machine** (Live Demo).

---

## 1. API Management Principles (20 mins)

**API Management (APIM)** is the centralized discipline and platform (e.g., **Azure API Management**, Apigee, Kong, AWS API Gateway) for publishing, securing, governing, and analyzing APIs across their lifecycle.

### Core Principles
1. **Decoupling Consumers from Backends:** External partners hit `api.bank.com/payments/v1/...`, never internal microservice hostnames/ports.
2. **Centralized Cross-Cutting Concerns:** Offload auth validation, TLS termination, rate limiting, logging, and schema checks from every microservice into a single policy layer.
3. **Self-Service Discoverability:** Developers discover, test, and subscribe to APIs without filing manual email tickets.
4. **Governance & Consistency:** Enforce uniform naming, versioning, security baselines, and error formats across dozens of microservice teams.

---

## 2. API Gateway vs. API Proxy (20 mins)

Although the terms are sometimes used casually, they serve distinct architectural roles:

| Aspect | API Proxy | API Gateway |
| :--- | :--- | :--- |
| **Scope** | Lightweight **1-to-1 intermediary** sitting in front of an existing API/backend. | **Full-featured entry point** managing routing across **multiple** microservices. |
| **Primary Responsibilities** | Forward requests, mask backend URL, apply basic policies (API key check, header rewrite, simple rate limit). | Dynamic routing, AuthN/AuthZ (JWT/OAuth2), **request aggregation/composition**, protocol translation (REST ↔ SOAP/gRPC), circuit breaking, caching. |
| **Intelligence** | Thin policy wrapper | Smart traffic router & orchestration edge (often paired with BFF). |
| **Example** | Nginx `proxy_pass` or a single APIM pass-through API definition. | Azure APIM / Kong / Envoy routing `/accounts/*` → Account Svc and `/payments/*` → Payment Svc. |

---

## 3. Managing API Traffic (20 mins)

Traffic management protects backend core systems (e.g., Core Banking Mainframe) from overload, noisy neighbors, and DDoS bursts.

### Key Controls
- **Rate Limiting:** Caps requests per time window (e.g., `100 requests / minute` per API Key or IP). Returns `429 Too Many Requests` + `Retry-After` header.
- **Throttling / Queuing:** Smooths bursts by delaying or shaping excess traffic instead of immediately failing.
- **Quotas:** Longer-term business consumption caps (e.g., `50,000 calls / month` for Starter Tier).
- **Spike Arrest:** Protects against sudden sub-second traffic surges (e.g., max `10 req / sec`) using a sliding window or leaky bucket.
- **Algorithms:**
  - *Token Bucket:* Tokens refill at steady rate; allows controlled short bursts up to bucket size.
  - *Leaky Bucket:* Processes requests at a constant smooth outflow rate.
- **Response Caching & Circuit Breaking:** Serve cached responses for read-heavy catalog APIs; trip circuit breaker if backend latency/5xx exceeds threshold.

---

## 4. Developer Portal, Productization & Monetization (25 mins)

### 4.1 Developer Portal
The "storefront" of an organization's APIs (e.g., ICICI API Developer Portal):
- Interactive **OpenAPI / Swagger "Try It Now"** documentation.
- Self-service registration, app creation, and Sandbox API Key / certificate onboarding.
- Code samples & SDKs (Java, Node.js, Python, C#), changelog, and SLA status.
- Usage analytics dashboard for partners (calls made, error rate, remaining quota).

### 4.2 API Productization & Monetization
Treating APIs as **Products** bundles technical endpoints into business **Plans/Tiers**:

| Monetization Model | How It Works | Banking / FinTech Example |
| :--- | :--- | :--- |
| **Freemium** | Free sandbox/low quota; paid upgrade for production scale. | Free 1,000 FX rate calls/month; paid tier for real-time streaming rates. |
| **Pay-As-You-Go (Metered)** | Billed per API call or per transaction volume. | ₹0.50 per KYC / PAN verification call. |
| **Tiered Subscription** | Fixed monthly fee for Silver / Gold / Enterprise SLA & throughput. | Corporate ERP banking integration plans. |
| **Revenue Sharing / Indirect** | Free APIs that drive core banking revenue (deposits, loan origination, card transactions). | Embedded checkout / UPI Collect APIs bringing merchant CASA balances. |

---

## 5. Demo: Create and Manage an Azure App Service and Azure Virtual Machine — For Free (\$0) (35 mins)

### Can Azure Deployment Be Demonstrated for Free?
**Yes!** Trainers and participants can deploy both demos at **\$0 cost**:

| Azure Service | Free Option | Classroom Notes & Limits |
| :--- | :--- | :--- |
| **Azure App Service** | **Free (`F1`) Tier — Always Free** | 10 apps, 1 GB storage, **60 CPU minutes/day** on Linux or Windows at **\$0/month** forever. *(Deployment Slots & custom SSL require `B1`/`S1`+).* |
| **Azure Virtual Machine** | **`Standard_B1s` — Free 12 Months** (Azure Free Account) | **750 hours/month** (1 VM 24/7) + 64 GB P6 SSD + 15 GB outbound transfer. Delete Resource Group after class to prevent charges once the 12-month free period ends. |
| **Azure Static Web Apps** | **Free Tier — Always Free** | Host `demos/02-web-app-ui` static frontend with free HTTPS. |
| **Azure Container Apps** | **Always-Free Monthly Grant** | First 180,000 vCPU-sec, 360,000 GiB-sec, and 2M requests/month free. |
| **Azure for Students** | **\$100 Credit + Free Services** | Academic email only — **no credit card required**. |

### Comparison: PaaS vs. IaaS

| Model | Type | Best For | Management Effort |
| :--- | :--- | :--- | :--- |
| **Azure App Service (`F1`)** | **PaaS** | Rapid Express API hosting, built-in HTTPS (`*.azurewebsites.net`), log streaming. | Low — Azure manages OS, Node.js runtime patches, load balancer. |
| **Azure Virtual Machine (`Standard_B1s`)** | **IaaS** | Full OS control, custom Nginx reverse proxy, `systemd`, custom firewalls. | High — You manage OS patching, NSG firewall, Nginx, systemd/PM2. |

Complete step-by-step **Azure Portal** instructions and runnable **Azure CLI (`az`)** scripts are provided in `demos/05-azure-deployment/`:
- `01-deploy-app-service.sh` — Defaults to **`--sku F1` (Always Free)**, deploys Express `demos/01-basic-api`, configures `npm start` + `SCM_DO_BUILD_DURING_DEPLOYMENT=true`, enables HTTPS-only & log streaming.
- `02-deploy-azure-vm.sh` — Provisions `Standard_B1s` Ubuntu VM, opens ports `22`/`80`/`443` via NSG, installs Node.js 20 + `systemd` + Nginx reverse proxy (`cloud-init.yaml`), and deploys the Express API.
- `README.md` — Portal walkthrough, APIM Consumption-tier connection, budget alert setup, and `az group delete` cleanup commands.

---

## Key Takeaways & Checkpoint Questions
1. Why do banks place an API Management layer in front of microservices instead of exposing microservice Load Balancers directly to partners?
2. Contrast **Rate Limiting** vs. **Quotas** vs. **Spike Arrest**.
3. When would you choose **Azure App Service** over an **Azure VM** for hosting a new REST API microservice?
