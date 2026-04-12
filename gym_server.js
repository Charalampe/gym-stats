const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const PORT = 3092;
const EVENTS = [20042, 19347];
const REFRESH_INTERVAL = 30_000; // 30s

let browser, page;
let cachedEvents = {};   // eventId -> event metadata
let cachedResults = {};   // code -> { label, code, entityType, eventId, eventLabel, data, fetchedAt }
let lastFetchTime = null;
let fetchInProgress = false;
let categoryCodes = [];   // all category codes across all events

// ─── Playwright: intercept responses ──────────────────────────
async function initBrowser() {
  console.log('[init] Launching browser...');
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();

  // Intercept all API responses
  page.on('response', async (response) => {
    const url = response.url();
    try {
      for (const eventId of EVENTS) {
        if (url.includes(`/api/live/events/${eventId}`)) {
          const text = await response.text();
          cachedEvents[eventId] = JSON.parse(text);
          const codes = cachedEvents[eventId].categories.map(c => c.code);
          for (const code of codes) {
            if (!categoryCodes.includes(code)) categoryCodes.push(code);
          }
          break;
        }
      }
      if (url.includes('/api/live/results/')) {
        const code = url.split('/api/live/results/')[1];
        const text = await response.text();
        // Find which event this category belongs to
        let catInfo = null;
        let eventId = null;
        for (const [eid, ev] of Object.entries(cachedEvents)) {
          const found = ev.categories?.find(c => c.code === code);
          if (found) { catInfo = found; eventId = Number(eid); break; }
        }
        cachedResults[code] = {
          label: catInfo?.label || code,
          code,
          entityType: catInfo?.entityType || 'EQU',
          eventId,
          eventLabel: cachedEvents[eventId]?.label || null,
          data: JSON.parse(text),
          fetchedAt: new Date().toISOString()
        };
      }
    } catch (e) {
      // ignore parse errors on non-json responses
    }
  });

  console.log('[init] Browser ready');
}

async function fetchAllData() {
  if (fetchInProgress) return;
  fetchInProgress = true;
  const t0 = Date.now();
  console.log('[fetch] Starting refresh...');

  try {
    // Fetch event data for any events we don't have yet
    for (const eventId of EVENTS) {
      if (!cachedEvents[eventId]) {
        await page.goto(`https://live.ffgym.fr/result/${eventId}`, {
          waitUntil: 'networkidle', timeout: 30000
        });
        await page.waitForTimeout(2000);
      }
    }

    // Navigate to each category page to trigger the results API call
    for (const code of categoryCodes) {
      // Skip if we just fetched it in the last 5s (from the initial nav)
      if (cachedResults[code] && (Date.now() - new Date(cachedResults[code].fetchedAt).getTime()) < 5000) {
        continue;
      }
      // Find which event this code belongs to
      let eventId = null;
      for (const [eid, ev] of Object.entries(cachedEvents)) {
        if (ev.categories.some(c => c.code === code)) { eventId = eid; break; }
      }
      console.log(`[fetch]   -> ${code}`);
      await page.goto(`https://live.ffgym.fr/result/${eventId || EVENTS[0]}/${code}`, {
        waitUntil: 'networkidle', timeout: 30000
      });
      await page.waitForTimeout(1500);
    }

    lastFetchTime = new Date().toISOString();
    const elapsed = Date.now() - t0;
    console.log(`[fetch] Done in ${elapsed}ms — ${Object.keys(cachedResults).length} categories cached`);
  } catch (e) {
    console.error(`[fetch] Error: ${e.message}`);
    // Try to recover
    try { await browser.close(); } catch (_) {}
    await initBrowser();
  } finally {
    fetchInProgress = false;
  }
}

// ─── Process data ─────────────────────────────────────────────
function processResults() {
  const categories = [];
  for (const [code, catInfo] of Object.entries(cachedResults)) {
    const raw = catInfo.data?.[0];
    if (!raw) continue;

    const apparatusMap = {};
    for (const app of (raw.apparatus || [])) apparatusMap[app.code] = app.label;
    const apparatusList = (raw.apparatus || []).map(a => a.label);

    const gymnasts = [];
    const teamsList = [];

    for (const team of (raw.teams || [])) {
      if (team.mark) teamsList.push({ club: team.club, city: team.city, label: team.label, total: team.mark.value });
      for (const entity of (team.entities || [])) {
        if (entity.type === 'IND' && entity.mark) {
          const g = { lastname: entity.lastname||'', firstname: entity.firstname||'', club: entity.club||team.club, city: entity.city||team.city, team: team.label, total: entity.mark.value, scores: {} };
          for (const am of (entity.mark.appMarks||[])) g.scores[apparatusMap[am.codeApp]||am.codeApp] = am.value;
          apparatusList.forEach(a => { if (g.scores[a]===undefined) g.scores[a]=0; });
          gymnasts.push(g);
        }
      }
    }
    gymnasts.sort((a, b) => b.total - a.total);
    teamsList.sort((a, b) => b.total - a.total);

    categories.push({
      code, label: catInfo.label, entityType: catInfo.entityType,
      eventId: catInfo.eventId, eventLabel: catInfo.eventLabel,
      apparatus: apparatusList, gymnasts, teams: teamsList, fetchedAt: catInfo.fetchedAt
    });
  }
  categories.sort((a, b) => {
    const ea = a.eventLabel || '';
    const eb = b.eventLabel || '';
    if (ea !== eb) return ea.localeCompare(eb);
    return a.label.localeCompare(b.label);
  });
  return categories;
}

// ─── HTTP Server ──────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (url.pathname === '/' || url.pathname === '/index.html') {
    const htmlPath = path.join(__dirname, 'gym_live.html');
    if (fs.existsSync(htmlPath)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(htmlPath));
    } else {
      res.writeHead(404); res.end('gym_live.html not found');
    }
  } else if (url.pathname === '/api/data') {
    const categories = processResults();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ events: cachedEvents, categories, lastFetchTime, refreshInterval: REFRESH_INTERVAL }));
  } else if (url.pathname === '/api/refresh') {
    fetchAllData();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'refreshing' }));
  } else {
    res.writeHead(404); res.end('Not found');
  }
});

// ─── Start ────────────────────────────────────────────────────
(async () => {
  await initBrowser();
  await fetchAllData();

  // Periodic refresh
  setInterval(fetchAllData, REFRESH_INTERVAL);

  server.listen(PORT, () => {
    console.log('');
    console.log('========================================');
    console.log('  Gym Live Server running!');
    console.log(`  Open: http://localhost:${PORT}`);
    console.log(`  Auto-refresh every ${REFRESH_INTERVAL / 1000}s`);
    console.log('========================================');
    console.log('');
  });
})();
