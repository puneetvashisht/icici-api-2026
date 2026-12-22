'use strict';

const { createApp, DEMO_BASIC_USER, DEMO_BASIC_PASS } = require('./app');

const PORT = Number(process.env.PORT) || 3001;
const app = createApp();

app.listen(PORT, () => {
  console.log(`[Express Banking API] Listening on http://localhost:${PORT}`);
  console.log(`[Express Banking API] Basic Auth demo creds -> ${DEMO_BASIC_USER}:${DEMO_BASIC_PASS}`);
});
