'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const { createSecurityFundamentalsRouter } = require('./01-security-fundamentals');
const { createApiKeyAndBasicAuthRouter } = require('./02-api-key-basic-auth');
const { createJwtAuthRouter } = require('./03-jwt-auth');
const { createOAuth2Router } = require('./04-oauth2-flows');

function createAuthSecurityApp(options = {}) {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  const apiKeyModule = createApiKeyAndBasicAuthRouter();

  app.use('/sec', createSecurityFundamentalsRouter(options));
  app.use('/auth', apiKeyModule.router);
  app.use('/auth/jwt', createJwtAuthRouter());
  app.use('/oauth', createOAuth2Router());

  return { app, seededApiKey: apiKeyModule.seededRawKey };
}

if (require.main === module) {
  const PORT = Number(process.env.AUTH_PORT) || 3004;
  const { app, seededApiKey } = createAuthSecurityApp();
  app.listen(PORT, () => {
    console.log(`[Express Auth & Security Suite] Listening on http://localhost:${PORT}`);
    console.log(`[Express Auth & Security Suite] Seeded Demo X-API-Key: ${seededApiKey}`);
  });
}

module.exports = { createAuthSecurityApp };
