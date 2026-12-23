'use strict';

const { createCryptoApp } = require('./app');

const PORT = Number(process.env.CRYPTO_PORT) || 3002;
const app = createCryptoApp();

app.listen(PORT, () => {
  console.log(`[Express Crypto API Demo] Listening on http://localhost:${PORT}`);
});
