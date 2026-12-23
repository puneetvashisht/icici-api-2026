#!/usr/bin/env bash
set -euo pipefail

# Module 7 Demo: Deploy Express Banking REST API to Azure App Service FREE TIER (F1 = $0/month)
# Prerequisites: az login

RG_NAME="rg-icici-api-training-free"
LOCATION="centralindia"
PLAN_NAME="plan-icici-api-free"
APP_NAME="icici-banking-api-$RANDOM"
SKU="${AZURE_APP_SKU:-F1}" # F1 = Always Free Tier ($0); override with AZURE_APP_SKU=B1 if needed

echo "1. Creating Resource Group: $RG_NAME"
az group create --name "$RG_NAME" --location "$LOCATION"

echo "2. Creating Linux App Service Plan (SKU: $SKU)"
az appservice plan create \
  --name "$PLAN_NAME" \
  --resource-group "$RG_NAME" \
  --sku "$SKU" \
  --is-linux

echo "3. Creating Node.js 20 LTS Web App: $APP_NAME"
az webapp create \
  --resource-group "$RG_NAME" \
  --plan "$PLAN_NAME" \
  --name "$APP_NAME" \
  --runtime "NODE:20-lts"

echo "4. Configuring Startup Command & App Settings"
az webapp config set \
  --resource-group "$RG_NAME" \
  --name "$APP_NAME" \
  --startup-file "npm start"

az webapp config appsettings set \
  --resource-group "$RG_NAME" \
  --name "$APP_NAME" \
  --settings NODE_ENV=production SCM_DO_BUILD_DURING_DEPLOYMENT=true DEMO_BASIC_USER=icici_dev

echo "5. Enabling HTTPS-Only & Application Logs"
az webapp update --resource-group "$RG_NAME" --name "$APP_NAME" --https-only true
az webapp log config --resource-group "$RG_NAME" --name "$APP_NAME" --application-logging filesystem --level information

echo "6. Deploying Express app from ../01-basic-api (Oryx runs npm install in Azure)"
pushd ../01-basic-api >/dev/null
zip -r /tmp/basic-api.zip package.json banking-service.js src/ >/dev/null
az webapp deploy --resource-group "$RG_NAME" --name "$APP_NAME" --src-path /tmp/basic-api.zip --type zip
popd >/dev/null

echo "Free-tier deployment complete! Test your live API:"
echo "  curl https://${APP_NAME}.azurewebsites.net/api/health"
echo "Clean up when done:"
echo "  az group delete --name $RG_NAME --yes --no-wait"
