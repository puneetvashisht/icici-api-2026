# Demo 05: Deploy & Manage Azure App Service and Azure VM — For Free ($0)

## Can Azure Deployment Be Demonstrated for Free?
**Yes!** You can run this entire classroom demonstration at **$0 cost** using Azure's Free Tier & Free Account options:

| Azure Service | Free Option | Limits / Notes for Classroom Demo |
| :--- | :--- | :--- |
| **Azure App Service** | **Free (`F1`) Tier — Always Free** | 10 apps, 1 GB storage, **60 CPU minutes/day** on shared Linux/Windows infrastructure. No Deployment Slots or Custom TLS (those start at `B1`/`S1`). Ideal for live API demos! |
| **Azure Virtual Machine** | **`Standard_B1s` — Free for 12 months** (Azure Free Account) | **750 hours/month** (1 VM running 24/7) + 64 GB P6 SSD + 15 GB bandwidth. *Note: Delete the Resource Group after class so Public IP/Disk don't accrue charges once the 12-month free window expires.* |
| **Azure Container Apps** | **Always-Free Monthly Grant** | First **180,000 vCPU-seconds**, **360,000 GiB-seconds**, and **2M requests/month** free. |
| **Azure Static Web Apps** | **Free Tier — Always Free** | Host `demos/02-web-app-ui` HTML/JS frontend at `$0` with free TLS! |
| **Azure for Students** | **$100 Credit + Free Services** | Requires only a university/academic email — **no credit card needed**. |

> **Cost Safety Tip:** Always set an **Azure Cost Management Budget Alert** (e.g., \$1 threshold) and run `az group delete --name <rg> --yes --no-wait` at the end of the workshop.

## Azure CLI Sign-In and Subscription Access

Azure CLI sign-in may require completing your organization's MFA prompt, especially after an administrator changes Conditional Access policies or when signing in from a new location. Sign in to the tenant that contains your Azure subscription and complete MFA in the browser:

```bash
az login --tenant <tenant-id>
az account list --output table
```

If the interactive browser sign-in cannot be used and your organization permits device-code authentication, try `az login --tenant <tenant-id> --use-device-code` and complete the MFA flow at the displayed URL. Follow your organization's authentication policy if device-code sign-in is blocked.

If `az account list` returns no subscriptions, authentication alone is not enough to deploy resources. In the Azure portal, switch to the intended directory and confirm that the account has an active subscription and permission to use it. Azure for Students or an Azure Free Account may require subscription activation first. Once access is available, select the intended subscription:

```bash
az account set --subscription <subscription-id>
```

`az login --allow-no-subscriptions` is for tenant-level operations that do not need an Azure subscription; it will not enable the resource deployments in this guide.

---

## Part A: Azure App Service (Free `F1` PaaS) — Portal & CLI Walkthrough

### Azure Portal Steps
1. Sign in to [https://portal.azure.com](https://portal.azure.com) → **Create a resource** → **Web App**.
2. Create Resource Group `rg-icici-api-training-free`.
3. Name: `icici-banking-api-<unique>`, Publish: **Code**, Runtime stack: **Node 20 LTS**, OS: **Linux**, Region: **Central India**.
4. Pricing Plan: Click **Explore pricing plans** → select **Free F1 ($0/month)**.
5. After creation, open **Settings → Environment variables** (`SCM_DO_BUILD_DURING_DEPLOYMENT=true`, `DEMO_BASIC_USER=icici_dev`).
6. Open **Settings → Configuration → Startup Command**: `npm start`.
7. Check **Monitoring → Log stream** and test `https://<app>.azurewebsites.net/api/health`.

### Or Run via Azure CLI
```bash
az login
bash 01-deploy-app-service.sh
```

---

## Part B: Azure Virtual Machine (`Standard_B1s` IaaS) — Portal & CLI Walkthrough

### Azure Portal Steps
1. Search **Virtual Machines** → **Create → Azure virtual machine**.
2. Image: **Ubuntu Server 22.04 LTS**, Size: **Standard_B1s (Free services eligible)**, Auth: **SSH public key**.
3. Under **Networking → Inbound port rules**, allow **SSH (22)**, **HTTP (80)**, **HTTPS (443)**.
4. Connect via SSH, install Node.js 20 + Nginx reverse proxy (`proxy_pass http://127.0.0.1:3001`), and run `src/server.js` as a `systemd` service.
5. Demonstrate **Networking → Network Security Group (NSG)** rules, **Monitoring → Metrics**, and **Stop (Deallocate)** vs **Delete**.

### Or Run via Azure CLI
```bash
az login
bash 02-deploy-azure-vm.sh
```

---

## Part C: Connecting to Azure API Management (APIM)
Once either App Service (`https://<app>.azurewebsites.net`) or VM (`http://<public-ip>`) is live:
1. Create an **Azure API Management** instance (**Consumption tier** — pay-per-call with generous low-traffic cost, pennies or free under $200 credit).
2. Go to **APIs → + Add API → HTTP**, set Web service URL to your App Service / VM URL.
3. Add **Inbound policies** (`rate-limit-by-key`, `validate-jwt`, `set-header` for `X-Correlation-ID`).
4. Publish via **Products** and test in the **Developer Portal**.
