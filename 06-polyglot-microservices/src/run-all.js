'use strict';

const { createPlatformInfraApp } = require('./platform-infra');
const {
  fetchCloudConfig,
  registerService,
  createAccountServiceApp,
  createPaymentServiceApp,
  createApiGatewayApp
} = require('./services');

async function startAll() {
  // 1. Start Cloud Config + Eureka Registry Simulator (Port 8761)
  const { app: infraApp } = createPlatformInfraApp();
  await new Promise((resolve) => infraApp.listen(8761, resolve));
  const infraUrl = 'http://127.0.0.1:8761';
  console.log('[1. Infra] Cloud Config + Discovery Registry listening on http://localhost:8761');

  // 2. Fetch centralized config & start Account Service (Port 9091)
  const accConfig = await fetchCloudConfig(infraUrl, 'account-service', 'prod');
  await new Promise((resolve) => createAccountServiceApp(accConfig).listen(9091, resolve));
  await registerService(infraUrl, 'ACCOUNT-SERVICE', 9091);
  console.log('[2. Account Service] Registered with config:', accConfig);

  // 3. Fetch centralized config & start Payment Service (Port 9092)
  const payConfig = await fetchCloudConfig(infraUrl, 'payment-service', 'prod');
  await new Promise((resolve) => createPaymentServiceApp({ infraUrl, config: payConfig }).listen(9092, resolve));
  await registerService(infraUrl, 'PAYMENT-SERVICE', 9092);
  console.log('[3. Payment Service] Registered with config:', payConfig);

  // 4. Start Express API Gateway (Port 8000)
  await new Promise((resolve) => createApiGatewayApp(infraUrl).listen(8000, resolve));
  console.log('[4. API Gateway] Listening on http://localhost:8000');
  console.log('\nTry via API Gateway:');
  console.log('  curl http://localhost:8000/accounts/ACC-1001');
  console.log('  curl -X POST http://localhost:8000/payments -H "Content-Type: application/json" -d \'{"fromAccountId":"ACC-1001","toAccountId":"ACC-1002","amount":5000}\'');
}

startAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
