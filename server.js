// AI Disclosure: Claude (Anthropic) was used to assist with writing this server.
// I reviewed, tested and can explain every part.
//
// Rideau Canal Skateway dashboard - Node.js + Express backend.
// Reads the 5-minute aggregations that Stream Analytics writes to Cosmos DB
// and serves them to the browser through a small JSON API.

require("dotenv").config();
const path = require("path");
const express = require("express");
const { CosmosClient } = require("@azure/cosmos");

const PORT = process.env.PORT || 3000;
const COSMOS_ENDPOINT = process.env.COSMOS_ENDPOINT;
const COSMOS_KEY = process.env.COSMOS_KEY;
const DATABASE_ID = process.env.COSMOS_DATABASE || "RideauCanalDB";
const CONTAINER_ID = process.env.COSMOS_CONTAINER || "SensorAggregations";

// The three monitored locations (same names the simulator sends).
const LOCATIONS = ["Dow's Lake", "Fifth Avenue", "NAC"];

if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
  console.error("Missing COSMOS_ENDPOINT or COSMOS_KEY. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const container = new CosmosClient({ endpoint: COSMOS_ENDPOINT, key: COSMOS_KEY })
  .database(DATABASE_ID)
  .container(CONTAINER_ID);

const app = express();
app.use(express.static(path.join(__dirname, "public")));
// Chart.js is served from the npm package (no external CDN needed)
app.get("/vendor/chart.umd.js", (req, res) =>
  res.sendFile(path.join(__dirname, "node_modules", "chart.js", "dist", "chart.umd.js"))
);

// Keep only the fields the browser needs (hide Cosmos system fields like _rid, _etag).
function clean(doc) {
  if (!doc) return null;
  const { _rid, _self, _etag, _attachments, _ts, ...rest } = doc;
  return rest;
}

// Latest 5-minute window for one location (query stays inside one partition).
async function latestFor(location) {
  const { resources } = await container.items
    .query(
      {
        query: "SELECT TOP 1 * FROM c WHERE c.location = @loc ORDER BY c.windowEnd DESC",
        parameters: [{ name: "@loc", value: location }],
      },
      { partitionKey: location }
    )
    .fetchAll();
  return clean(resources[0]);
}

// Overall status = the worst status among the three locations.
function overallStatus(latest) {
  const statuses = latest.filter(Boolean).map((d) => d.safetyStatus);
  if (statuses.length === 0) return "No data";
  if (statuses.includes("Unsafe")) return "Unsafe";
  if (statuses.includes("Caution")) return "Caution";
  return "Safe";
}

// GET /api/latest -> latest window for each location + overall status
app.get("/api/latest", async (req, res) => {
  try {
    const latest = await Promise.all(LOCATIONS.map(latestFor));
    res.json({
      generatedAt: new Date().toISOString(),
      overallStatus: overallStatus(latest),
      locations: LOCATIONS.map((name, i) => ({ location: name, data: latest[i] })),
    });
  } catch (err) {
    console.error("GET /api/latest failed:", err.message);
    res.status(503).json({ error: "Could not read data from Cosmos DB." });
  }
});

// GET /api/history?hours=1 -> all windows from the last N hours (default 1), oldest first
app.get("/api/history", async (req, res) => {
  const hours = Math.min(Math.max(Number(req.query.hours) || 1, 1), 24);
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  try {
    const { resources } = await container.items
      .query({
        query: "SELECT * FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC",
        parameters: [{ name: "@since", value: since }],
      })
      .fetchAll();
    const byLocation = Object.fromEntries(LOCATIONS.map((l) => [l, []]));
    for (const doc of resources) {
      if (byLocation[doc.location]) byLocation[doc.location].push(clean(doc));
    }
    res.json({ hours, since, locations: byLocation });
  } catch (err) {
    console.error("GET /api/history failed:", err.message);
    res.status(503).json({ error: "Could not read data from Cosmos DB." });
  }
});

// GET /health -> simple check for App Service
app.get("/health", (req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`Rideau Canal dashboard running on http://localhost:${PORT}`);
});
