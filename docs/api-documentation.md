# API Documentation · Rideau Canal Dashboard

Base URL: `http://localhost:3000` (local) or `https://<your-app>.azurewebsites.net` (Azure).
All responses are JSON. Data comes from Cosmos DB (`RideauCanalDB` / `SensorAggregations`).

---

## GET `/api/latest`

The latest 5-minute window for each of the 3 locations, plus the overall status.
**Overall status** = the worst status among the 3 locations (Unsafe > Caution > Safe). `No data` if there are no documents yet.

**Example request:** `GET /api/latest`

**Example response:**

```json
{
  "generatedAt": "2026-12-12T15:31:04.112Z",
  "overallStatus": "Unsafe",
  "locations": [
    {
      "location": "Dow's Lake",
      "data": {
        "id": "Dow's Lake-2026-12-12T15:30:00.0000000Z",
        "location": "Dow's Lake",
        "windowEnd": "2026-12-12T15:30:00.0000000Z",
        "avgIceThickness": 32.84,
        "minIceThickness": 31.9,
        "maxIceThickness": 33.7,
        "avgSurfaceTemperature": -5.91,
        "minSurfaceTemperature": -6.6,
        "maxSurfaceTemperature": -5.2,
        "maxSnowAccumulation": 4.6,
        "avgExternalTemperature": -11.87,
        "readingCount": 30,
        "safetyStatus": "Safe"
      }
    },
    { "location": "Fifth Avenue", "data": { "...": "same fields", "safetyStatus": "Caution" } },
    { "location": "NAC", "data": { "...": "same fields", "safetyStatus": "Unsafe" } }
  ]
}
```

If a location has no window yet, its `data` is `null`.

---

## GET `/api/history?hours=1`

All windows from the last N hours (default **1**, min 1, max 24), grouped by location, oldest first. Used by the trend charts.

**Example request:** `GET /api/history?hours=1`

**Example response:**

```json
{
  "hours": 1,
  "since": "2026-12-12T14:31:04.200Z",
  "locations": {
    "Dow's Lake": [
      { "windowEnd": "2026-12-12T14:35:00.0000000Z", "avgIceThickness": 33.1, "avgSurfaceTemperature": -6.2, "safetyStatus": "Safe", "...": "other fields" },
      { "windowEnd": "2026-12-12T14:40:00.0000000Z", "avgIceThickness": 32.7, "avgSurfaceTemperature": -5.8, "safetyStatus": "Safe", "...": "other fields" }
    ],
    "Fifth Avenue": [ "..." ],
    "NAC": [ "..." ]
  }
}
```

---

## GET `/health`

Simple check that the server is running.

**Response:** `{ "status": "ok" }`

---

## Errors

If Cosmos DB cannot be reached, `/api/latest` and `/api/history` return **HTTP 503** with:

```json
{ "error": "Could not read data from Cosmos DB." }
```

The real error is written to the server log only (never sent to the browser).
