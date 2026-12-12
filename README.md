# Rideau Canal Dashboard

**CST8916 · Final Project · Georges Ndongmo Ngepi**

Part of the Rideau Canal Skateway real-time monitoring system. Main documentation: [rideau-canal-monitoring](https://github.com/NgepiGeorges/rideau-canal-monitoring)

**Live dashboard:** `[ADD YOUR APP SERVICE URL HERE]`

---

## 1. Overview

A web dashboard that shows the skateway conditions in near real time. It reads the 5-minute aggregations that Azure Stream Analytics writes to **Azure Cosmos DB**.

**Features**

- **3 location cards** (Dow's Lake, Fifth Avenue, NAC): average ice thickness (with min/max), average surface temperature (with min/max), max snow, average external temperature, reading count
- **Safety status badges**: Safe (green), Caution (orange), Unsafe (red)
- **Overall system status**: the worst status of the 3 locations
- **Historical trend charts** for the last hour: ice thickness and surface temperature, one line per location
- **Auto-refresh every 30 seconds**

**Technologies:** Node.js 20+, Express, `@azure/cosmos`, `dotenv`, HTML/CSS/JavaScript, Chart.js (served from the npm package, no CDN).

## 2. Prerequisites

- Node.js 20 or newer
- An Azure Cosmos DB for NoSQL account with database `RideauCanalDB` and container `SensorAggregations` (partition key `/location`), filled by the Stream Analytics job

## 3. Installation

```powershell
git clone https://github.com/NgepiGeorges/rideau-canal-dashboard.git
cd rideau-canal-dashboard
npm install
```

## 4. Configuration

Copy `.env.example` to `.env` and fill in the values from **Cosmos DB → Settings → Keys**:

| Variable | Value |
| --- | --- |
| `COSMOS_ENDPOINT` | Cosmos DB **URI**, e.g. `https://<account>.documents.azure.com:443/` |
| `COSMOS_KEY` | Cosmos DB **PRIMARY KEY** |
| `COSMOS_DATABASE` | `RideauCanalDB` |
| `COSMOS_CONTAINER` | `SensorAggregations` |
| `PORT` | `3000` (App Service sets its own port automatically) |

Run it:

```powershell
npm start
```

Open `http://localhost:3000`.

## 5. API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/latest` | Latest 5-minute window for each location + overall status |
| GET | `/api/history?hours=1` | All windows from the last N hours (default 1), grouped by location |
| GET | `/health` | Health check: `{ "status": "ok" }` |

Example requests and responses: [`docs/api-documentation.md`](docs/api-documentation.md).

**How the queries work**

- `/api/latest` runs one query **per location** inside its partition (`/location`): `SELECT TOP 1 * FROM c WHERE c.location = @loc ORDER BY c.windowEnd DESC`. Queries inside one partition are fast and cheap.
- `/api/history` runs `SELECT * FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC`, then groups the rows by location.
- Parameters (`@loc`, `@since`) are used instead of string concatenation, so the queries are safe.

## 6. Deployment to Azure App Service

1. **Create the web app:** Azure portal → **Create a resource → Web App**
   - Resource group: the project resource group
   - Name: `rideau-dashboard-<suffix>`
   - Publish: **Code** · Runtime stack: **Node 20 LTS** · OS: **Linux**
   - Region: same as the other resources · Pricing plan: **Free F1**
2. **App settings:** web app → **Settings → Environment variables → App settings → + Add**:
   `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`, `COSMOS_CONTAINER` → **Apply → Confirm**
3. **Allow GitHub deployment:** **Settings → Configuration → General settings** → turn on **SCM Basic Auth Publishing Credentials** → **Apply**
4. **Deploy:** **Deployment Center** → Source **GitHub** → this repository, branch `main` → Authentication **Basic authentication** → **Save**. Azure adds a GitHub Actions workflow and deploys.
5. Wait for the green check in the repository's **Actions** tab, then open the **Default domain**.

App Service runs `npm start` automatically (from `package.json`) and gives the app its port through `PORT`.

## 7. Dashboard Features

| Feature | How it works |
| --- | --- |
| Real-time updates | `public/app.js` calls `/api/latest` and `/api/history` every 30 seconds (`setInterval`) and updates the page without reloading |
| Charts | Chart.js line charts; the charts are created once and only their data is updated at each refresh |
| Safety status | The status comes from Stream Analytics (`safetyStatus`). The card border and badge color follow it: green / orange / red |
| Overall status | Worst status of the 3 locations, shown in the header |

## 8. Troubleshooting

| Problem | Fix |
| --- | --- |
| `Missing COSMOS_ENDPOINT or COSMOS_KEY` | Create `.env` (local) or add the App settings (Azure) |
| Cards say **No data** | Stream Analytics writes the first row only after a 5-minute window closes. Check the job is **Running** and the simulator is sending |
| "Could not load data" on the page | Check the server log. Usually a wrong key or endpoint, or wrong database/container name |
| Charts are empty | They show the last hour only. Keep the simulator and the job running for at least 15–30 minutes |
| App Service shows 503 / "Quota exceeded" | The Free F1 plan has a daily CPU limit. Wait for the reset or scale up if your subscription allows |

## AI Disclosure

Claude (Anthropic) was used to assist with writing the server, the front end and this README. I reviewed and tested the code and can explain every part.
