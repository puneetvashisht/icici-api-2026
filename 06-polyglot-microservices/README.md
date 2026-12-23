# Demo 06: Microservice-to-Microservice, Cloud Config, Discovery, API Gateway & Polyglot Node.js

Inspired by [icici-training-2025/microservices](https://github.com/puneetvashisht/icici-training-2025/tree/main/microservices) (`eureka-server-app`, `spring-cloud-config-server`, `spring-api-gateway-app`, `trip-app`, `trip-booking-app`, and `node-app/connect.js`).

## Option A: Run All-in-One Express Microservices Stack (No Java required)
```bash
npm install
npm test
npm run start:all
```
This boots:
1. **Cloud Config + Discovery Registry** (`http://localhost:8761`)
2. **Account Service** (`9091`) — pulls `minBalance` from Cloud Config & registers itself
3. **Payment Service** (`9092`) — discovers `ACCOUNT-SERVICE` dynamically and debits over HTTP
4. **API Gateway** (`http://localhost:8000`) — routes `/accounts/**` and `/payments/**`

## Option B: Heterogeneous Polyglot (Java Spring Cloud + Node.js Express)
Start the Java services (`eureka-server-app` on `8761`, `spring-cloud-config-server` on `8888`, `spring-api-gateway-app` on `8000`), then register the Express FX microservice into Eureka using `eureka-js-client`:
```bash
npm run start:eureka-bridge
```
Spring Cloud Gateway can then route `uri: lb://node-fx-service` directly to the Node.js Express microservice!
