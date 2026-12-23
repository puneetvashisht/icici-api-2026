'use strict';

/**
 * Heterogeneous Polyglot Bridge (Java Spring Cloud + Node.js Express)
 * Adapted from: https://github.com/puneetvashisht/icici-training-2025/tree/main/microservices/node-app/connect.js
 *
 * Run this alongside Java `eureka-server-app` (8761), `spring-cloud-config-server` (8888),
 * and `spring-api-gateway-app` (8000) so Java and Node.js services discover & call each other!
 */

const express = require('express');
const { Eureka } = require('eureka-js-client');

const PORT = Number(process.env.PORT) || 3005;
const EUREKA_HOST = process.env.EUREKA_HOST || 'localhost';
const EUREKA_PORT = Number(process.env.EUREKA_PORT) || 8761;
const CONFIG_SERVER_URL = process.env.CONFIG_SERVER_URL || 'http://localhost:8888';

async function loadSpringCloudConfig(appName = 'node-fx-service', profile = 'default') {
  try {
    const res = await fetch(`${CONFIG_SERVER_URL}/${appName}/${profile}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.propertySources?.[0]?.source || {};
  } catch (err) {
    console.warn(`[Polyglot Node] Config Server unavailable (${err.message}); using fallback defaults.`);
    return { usdToInrRate: 84.25, eurToInrRate: 91.1 };
  }
}

async function start() {
  const config = await loadSpringCloudConfig();
  const app = express();
  app.use(express.json());

  app.get('/api/fx/rates', (_req, res) => {
    res.json({
      service: 'node-fx-service',
      runtime: `Node.js ${process.version} + Express`,
      configSource: CONFIG_SERVER_URL,
      rates: config
    });
  });

  app.listen(PORT, () => {
    console.log(`[Polyglot Node] Express FX Service listening on http://localhost:${PORT}`);

    const client = new Eureka({
      instance: {
        app: 'node-fx-service',
        hostName: 'localhost',
        ipAddr: '127.0.0.1',
        port: { $: PORT, '@enabled': 'true' },
        vipAddress: 'node-fx-service',
        statusPageUrl: `http://localhost:${PORT}/api/fx/rates`,
        dataCenterInfo: {
          '@class': 'com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo',
          name: 'MyOwn'
        }
      },
      eureka: {
        host: EUREKA_HOST,
        port: EUREKA_PORT,
        servicePath: '/eureka/apps/'
      }
    });

    client.start((error) => {
      if (error) {
        console.warn('[Polyglot Node] Eureka registration warning (is Eureka running on 8761?):', error.message);
      } else {
        console.log('[Polyglot Node] Registered with Spring Cloud Eureka on port', EUREKA_PORT);
      }
    });
  });
}

start();
