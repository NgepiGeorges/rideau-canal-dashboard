// AI Disclosure: Claude (Anthropic) was used to assist with writing this script.
// I reviewed, tested and can explain every part.
//
// Front end: calls the API every 30 seconds, draws the 3 location cards,
// the overall status, and the last-hour charts (Chart.js).

const REFRESH_MS = 30000;
const COLORS = { "Dow's Lake": "#4fb3ff", "Fifth Avenue": "#f2c14e", NAC: "#c77dff" };
let iceChart;
let tempChart;

function badgeClass(status) {
  if (status === "Safe") return "badge-safe";
  if (status === "Caution") return "badge-caution";
  if (status === "Unsafe") return "badge-unsafe";
  return "badge-none";
}

function fmt(value, unit) {
  return value === undefined || value === null ? "–" : `${Number(value).toFixed(1)} ${unit}`;
}

function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// One card per location
function renderCards(locations) {
  const cards = document.getElementById("cards");
  cards.innerHTML = "";
  for (const { location, data } of locations) {
    const status = data ? data.safetyStatus : "No data";
    const card = document.createElement("article");
    card.className = `card ${status.toLowerCase()}`;
    card.innerHTML = data
      ? `
        <div class="card-head">
          <h2>${location}</h2>
          <span class="badge ${badgeClass(status)}">${status}</span>
        </div>
        <div class="metrics">
          <div class="metric"><span class="label">Ice thickness (avg)</span>
            <span class="value">${fmt(data.avgIceThickness, "cm")}</span>
            <span class="range">min ${fmt(data.minIceThickness, "")} · max ${fmt(data.maxIceThickness, "")}</span></div>
          <div class="metric"><span class="label">Surface temp (avg)</span>
            <span class="value">${fmt(data.avgSurfaceTemperature, "°C")}</span>
            <span class="range">min ${fmt(data.minSurfaceTemperature, "")} · max ${fmt(data.maxSurfaceTemperature, "")}</span></div>
          <div class="metric"><span class="label">Snow (max)</span>
            <span class="value">${fmt(data.maxSnowAccumulation, "cm")}</span></div>
          <div class="metric"><span class="label">External temp (avg)</span>
            <span class="value">${fmt(data.avgExternalTemperature, "°C")}</span></div>
        </div>
        <p class="card-foot">Window ending ${timeLabel(data.windowEnd)} · ${data.readingCount} readings</p>`
      : `
        <div class="card-head"><h2>${location}</h2><span class="badge badge-none">No data</span></div>
        <p class="card-foot">Waiting for the first 5-minute window…</p>`;
    cards.appendChild(card);
  }
}

function renderOverall(status) {
  const badge = document.getElementById("overall-badge");
  badge.className = `badge ${badgeClass(status)}`;
  badge.textContent = status;
}

// Build or update one line chart (one line per location)
function drawChart(existing, canvasId, history, field) {
  const labelsSet = new Set();
  Object.values(history).forEach((rows) => rows.forEach((r) => labelsSet.add(r.windowEnd)));
  const times = [...labelsSet].sort();
  const datasets = Object.entries(history).map(([location, rows]) => {
    const byTime = Object.fromEntries(rows.map((r) => [r.windowEnd, r[field]]));
    return {
      label: location,
      data: times.map((t) => (t in byTime ? byTime[t] : null)),
      borderColor: COLORS[location],
      backgroundColor: COLORS[location],
      tension: 0.3,
      spanGaps: true,
    };
  });
  const labels = times.map(timeLabel);

  if (existing) {
    existing.data.labels = labels;
    existing.data.datasets = datasets;
    existing.update();
    return existing;
  }
  return new Chart(document.getElementById(canvasId), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "#e8f1f8" } } },
      scales: {
        x: { ticks: { color: "#9fb6c9" }, grid: { color: "#24405a" } },
        y: { ticks: { color: "#9fb6c9" }, grid: { color: "#24405a" } },
      },
    },
  });
}

async function refresh() {
  const info = document.getElementById("refresh-info");
  try {
    const [latestRes, historyRes] = await Promise.all([fetch("/api/latest"), fetch("/api/history?hours=1")]);
    if (!latestRes.ok || !historyRes.ok) throw new Error("API error");
    const latest = await latestRes.json();
    const history = await historyRes.json();

    renderOverall(latest.overallStatus);
    renderCards(latest.locations);
    iceChart = drawChart(iceChart, "iceChart", history.locations, "avgIceThickness");
    tempChart = drawChart(tempChart, "tempChart", history.locations, "avgSurfaceTemperature");

    info.textContent = `Auto-refresh every 30 seconds · last updated ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    info.textContent = "Could not load data. Retrying in 30 seconds…";
  }
}

refresh();
setInterval(refresh, REFRESH_MS);
