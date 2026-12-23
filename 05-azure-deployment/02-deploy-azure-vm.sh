#!/usr/bin/env bash
set -euo pipefail

# Module 7 Demo: Deploy Express Banking REST API onto an Azure Virtual Machine
# Cost: Standard_B1s (1 vCPU, 1 GB RAM) is FREE for 750 hours/month for 12 months on Azure Free Account!
# Prerequisites: az login

RG_NAME="rg-icici-vm-training"
LOCATION="centralindia"
VM_NAME="vm-icici-api-01"
ADMIN_USER="azureuser"

echo "1. Creating Resource Group: $RG_NAME"
az group create --name "$RG_NAME" --location "$LOCATION"

echo "2. Creating Ubuntu 22.04 LTS VM (Standard_B1s - Free Tier eligible) with cloud-init"
az vm create \
  --resource-group "$RG_NAME" \
  --name "$VM_NAME" \
  --image Ubuntu2204 \
  --size Standard_B1s \
  --admin-username "$ADMIN_USER" \
  --generate-ssh-keys \
  --custom-data cloud-init.yaml \
  --public-ip-sku Standard

echo "3. Opening HTTP (80) and HTTPS (443) via Network Security Group (NSG)"
az vm open-port --resource-group "$RG_NAME" --name "$VM_NAME" --port 80 --priority 1001
az vm open-port --resource-group "$RG_NAME" --name "$VM_NAME" --port 443 --priority 1002

PUBLIC_IP=$(az vm show -d -g "$RG_NAME" -n "$VM_NAME" --query publicIps -o tsv)

echo "4. Copying Express API files, installing dependencies, and starting systemd service"
scp -o StrictHostKeyChecking=no -r ../01-basic-api/package.json ../01-basic-api/banking-service.js ../01-basic-api/src "${ADMIN_USER}@${PUBLIC_IP}:/tmp/api-pkg/"
ssh -o StrictHostKeyChecking=no "${ADMIN_USER}@${PUBLIC_IP}" "sudo mkdir -p /opt/banking-api && sudo cp -r /tmp/api-pkg/* /opt/banking-api/ && cd /opt/banking-api && sudo npm install --omit=dev && sudo systemctl restart banking-api"

echo "VM Deployment complete! Test via Nginx reverse proxy on port 80:"
echo "  curl http://${PUBLIC_IP}/api/health"
echo "Clean up when done (prevents disk/IP charges after 12-month free window):"
echo "  az group delete --name $RG_NAME --yes --no-wait"
