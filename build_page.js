const fs = require('fs');
const allResults = JSON.parse(fs.readFileSync('all_results.json', 'utf-8'));

// Process each category into a clean structure
const categories = [];

for (const [code, catInfo] of Object.entries(allResults)) {
  const raw = catInfo.data[0];
  if (!raw) continue;

  const apparatusMap = {};
  for (const app of raw.apparatus) {
    apparatusMap[app.code] = app.label;
  }
  const apparatusList = raw.apparatus.map(a => a.label);

  const gymnasts = [];
  const teamTotals = {};

  for (const team of (raw.teams || [])) {
    const teamKey = `${team.club}|${team.label}`;
    // Team total from markRank and team score
    if (team.mark) {
      teamTotals[teamKey] = { club: team.club, city: team.city, label: team.label, total: team.mark.value };
    }

    for (const entity of (team.entities || [])) {
      if (entity.type === 'IND' && entity.mark) {
        const g = {
          lastname: entity.lastname || '',
          firstname: entity.firstname || '',
          club: entity.club || team.club,
          city: entity.city || team.city,
          team: team.label,
          total: entity.mark.value,
          scores: {}
        };

        for (const appMark of (entity.mark.appMarks || [])) {
          const appName = apparatusMap[appMark.codeApp] || appMark.codeApp;
          g.scores[appName] = appMark.value;
        }

        // Ensure all apparatus have a score
        apparatusList.forEach(a => {
          if (g.scores[a] === undefined) g.scores[a] = 0;
        });

        gymnasts.push(g);
      }
    }
  }

  gymnasts.sort((a, b) => b.total - a.total);

  // Sort team totals
  const teamList = Object.entries(teamTotals)
    .map(([key, t]) => ({ key, ...t }))
    .sort((a, b) => b.total - a.total);

  categories.push({
    code,
    label: catInfo.label,
    entityType: catInfo.entityType,
    eventId: catInfo.eventId,
    eventLabel: catInfo.eventLabel,
    apparatus: apparatusList,
    gymnasts,
    teams: teamList
  });
}

// Sort categories by event label then category label
categories.sort((a, b) => {
  const ea = a.eventLabel || '';
  const eb = b.eventLabel || '';
  if (ea !== eb) return ea.localeCompare(eb);
  return a.label.localeCompare(b.label);
});

console.log(`Processed ${categories.length} categories:`);
categories.forEach(c => console.log(`  ${c.label}: ${c.gymnasts.length} gymnasts, ${c.teams.length} teams, apparatus: ${c.apparatus.join(', ')}`));

// Generate HTML
const CLUB_COLORS_PALETTE = [
  '#2d6cdf','#e74c3c','#2ecc71','#f39c12','#9b59b6',
  '#1abc9c','#e67e22','#3498db','#e84393','#00b894',
  '#6c5ce7','#fd79a8','#636e72','#d63031','#0984e3',
  '#00cec9','#fdcb6e','#a29bfe','#fab1a0','#55efc4'
];

// Collect all clubs across all categories
const allClubs = [...new Set(categories.flatMap(c => c.gymnasts.map(g => g.club)))].sort();
const CLUB_COLORS = {};
allClubs.forEach((c, i) => { CLUB_COLORS[c] = CLUB_COLORS_PALETTE[i % CLUB_COLORS_PALETTE.length]; });

// Group categories by event
const eventGroups = [];
let _currentEvent = null;
for (const cat of categories) {
  const eid = cat.eventId || 'default';
  if (!_currentEvent || _currentEvent.id !== eid) {
    _currentEvent = { id: eid, label: cat.eventLabel || 'Compétition', categories: [] };
    eventGroups.push(_currentEvent);
  }
  _currentEvent.categories.push(cat);
}

// Build category tabs HTML with event group labels
let catTabsHtml = '';
let _globalIdx = 0;
for (const eg of eventGroups) {
  if (eventGroups.length > 1) {
    catTabsHtml += `  <div class="event-label">${eg.label}</div>\n`;
  }
  for (const c of eg.categories) {
    catTabsHtml += `  <div class="cat-tab${_globalIdx === 0 ? ' active' : ''}" data-cat="${_globalIdx}">
    ${c.label}
    <span class="cat-count">${c.gymnasts.length} gym. · ${c.teams.length} éq.</span>
  </div>\n`;
    _globalIdx++;
  }
}

// Dynamic title
const pageTitle = eventGroups.length === 1 ? eventGroups[0].label : 'Résultats Gymnastique';
const pageSubtitle = eventGroups.length === 1
  ? 'Saison 2026'
  : eventGroups.map(e => e.label).join(' · ');

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${pageTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; background: #f0f2f5; color: #1a1a2e; padding: 16px; }
    h1 { text-align: center; font-size: 1.4rem; margin-bottom: 4px; }
    .subtitle { text-align: center; color: #666; font-size: 0.85rem; margin-bottom: 16px; }

    /* Category selector */
    .cat-tabs { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-bottom: 16px; }
    .cat-tab {
      padding: 8px 16px; border: 2px solid #ddd; border-radius: 10px; cursor: pointer;
      font-size: 0.8rem; font-weight: 600; color: #555; background: #fff;
      transition: all 0.2s; text-align: center;
    }
    .cat-tab:hover { border-color: #2d6cdf; color: #2d6cdf; }
    .cat-tab.active { background: #1a1a2e; color: #fff; border-color: #1a1a2e; }
    .cat-tab .cat-count { display: block; font-size: 0.7rem; font-weight: 400; color: inherit; opacity: 0.7; }

    .cat-content { display: none; }
    .cat-content.active { display: block; }

    /* Sub-tabs */
    .sub-tabs { display: flex; gap: 4px; margin-bottom: 14px; justify-content: center; }
    .sub-tab {
      padding: 6px 16px; border: none; background: #e0e0e0; border-radius: 8px 8px 0 0;
      cursor: pointer; font-size: 0.8rem; font-weight: 600; color: #555; transition: all 0.15s;
    }
    .sub-tab:hover { background: #d0d0d0; }
    .sub-tab.active { background: #1a1a2e; color: #fff; }
    .sub-content { display: none; }
    .sub-content.active { display: block; }

    /* Stats */
    .stats { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; margin-bottom: 14px; }
    .stat-card { background: #fff; border-radius: 10px; padding: 10px 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); text-align: center; min-width: 100px; }
    .stat-card .val { font-size: 1.2rem; font-weight: 700; color: #2d6cdf; }
    .stat-card .lbl { font-size: 0.7rem; color: #888; margin-top: 2px; }

    /* Controls */
    .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center; margin-bottom: 12px; }
    .controls label { font-size: 0.8rem; font-weight: 600; color: #444; }
    .controls select, .controls input { padding: 5px 8px; border: 1px solid #ccc; border-radius: 6px; font-size: 0.8rem; background: #fff; }
    .controls input { width: 180px; }
    .reset-btn { padding: 5px 12px; background: #e74c3c; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 0.75rem; }
    .reset-btn:hover { background: #c0392b; }

    /* Tables */
    .table-wrap { overflow-x: auto; background: #fff; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.07); margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    th { background: #1a1a2e; color: #fff; padding: 8px 10px; text-align: left; cursor: pointer; user-select: none; white-space: nowrap; }
    th:hover { background: #2d2d4e; }
    th .arrow { margin-left: 3px; font-size: 0.65rem; opacity: 0.5; }
    th.sorted-asc .arrow::after { content: '▲'; }
    th.sorted-desc .arrow::after { content: '▼'; }
    th:not(.sorted-asc):not(.sorted-desc) .arrow::after { content: '⇅'; }
    td { padding: 6px 10px; border-bottom: 1px solid #eee; white-space: nowrap; }
    tr:hover td { background: #f5f8ff; }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td.rank { text-align: center; font-weight: 700; color: #888; }
    td.total { font-weight: 700; color: #2d6cdf; }
    .bar-cell { position: relative; }
    .bar-cell .bar { position: absolute; left: 0; top: 2px; bottom: 2px; background: rgba(45,108,223,0.08); border-radius: 3px; z-index: 0; }
    .bar-cell span { position: relative; z-index: 1; }

    /* Team expandable */
    .team-row { cursor: pointer; }
    .team-row:hover td { background: #f0f4ff; }
    .team-row td:first-child::before { content: '▶ '; font-size: 0.65rem; color: #aaa; display: inline-block; }
    .team-row.expanded td:first-child::before { content: '▼ '; color: #2d6cdf; }
    .member-row td { background: #fafbfe; font-size: 0.75rem; color: #555; }
    .member-row td:first-child { padding-left: 28px; }
    .member-hidden { display: none; }

    /* Timeline */
    .viz-wrap { background: #fff; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.07); padding: 20px; margin-bottom: 16px; }
    .viz-wrap h3 { font-size: 0.9rem; color: #1a1a2e; margin-bottom: 4px; }
    .viz-hint { font-size: 0.72rem; color: #999; margin-bottom: 12px; }

    .swim-lane { position: relative; margin-bottom: 6px; }
    .swim-lane-label { font-size: 0.72rem; font-weight: 700; color: #555; width: 44px; text-align: right; position: absolute; left: 0; top: 50%; transform: translateY(-50%); }
    .swim-lane-track { margin-left: 48px; margin-right: 48px; position: relative; height: 32px; background: linear-gradient(90deg, rgba(231,76,60,0.03), rgba(46,204,113,0.03)); border-radius: 5px; border-bottom: 1px solid #f0f0f0; }

    .tl-dot {
      position: absolute; width: 11px; height: 11px; border-radius: 50%; top: 50%;
      transform: translate(-50%, -50%); cursor: pointer; border: 1.5px solid #fff;
      box-shadow: 0 1px 3px rgba(0,0,0,0.15); transition: transform 0.12s; z-index: 1;
    }
    .tl-dot:hover { transform: translate(-50%, -50%) scale(1.7); box-shadow: 0 2px 8px rgba(0,0,0,0.3); z-index: 100; }

    .tl-axis { position: relative; height: 3px; background: #e0e0e0; border-radius: 2px; margin: 0 48px; }
    .tl-tick { position: absolute; top: -5px; width: 1px; height: 13px; background: #ccc; }
    .tl-tick-label { position: absolute; top: 12px; font-size: 0.65rem; color: #999; transform: translateX(-50%); }

    .tl-tooltip {
      display: none; position: fixed; background: #1a1a2e; color: #fff; padding: 8px 12px;
      border-radius: 8px; font-size: 0.75rem; line-height: 1.4; pointer-events: none; z-index: 1000;
      max-width: 250px; box-shadow: 0 4px 14px rgba(0,0,0,0.25);
    }

    /* Team viz bars */
    .team-bar-row { display: flex; align-items: center; margin-bottom: 6px; gap: 6px; }
    .team-bar-label { width: 180px; min-width: 180px; font-size: 0.72rem; text-align: right; color: #444; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .team-bar-track { flex: 1; height: 22px; background: #f0f0f0; border-radius: 5px; position: relative; }
    .team-bar-range { position: absolute; top: 3px; bottom: 3px; border-radius: 3px; opacity: 0.35; }
    .team-bar-dot { position: absolute; width: 7px; height: 7px; border-radius: 50%; top: 50%; transform: translate(-50%, -50%); border: 1px solid #fff; z-index: 2; }
    .team-bar-val { width: 65px; min-width: 65px; font-size: 0.75rem; font-weight: 700; color: #2d6cdf; text-align: right; }

    .viz-legend { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; justify-content: center; }
    .viz-legend-item { display: flex; align-items: center; gap: 4px; font-size: 0.68rem; color: #555; cursor: pointer; padding: 2px 6px; border-radius: 10px; }
    .viz-legend-item:hover { background: #f0f0f0; }
    .viz-legend-item.dimmed { opacity: 0.25; }
    .viz-legend-dot { width: 9px; height: 9px; border-radius: 50%; border: 1px solid rgba(0,0,0,0.12); }

    /* Gaps table */
    .gap-bar-bg { background: #f0f0f0; border-radius: 3px; height: 12px; position: relative; }
    .gap-bar-fill { height: 100%; border-radius: 3px; }

    .event-label {
      width: 100%; font-size: 0.85rem; font-weight: 700; color: #1a1a2e;
      margin-top: 10px; padding: 4px 0; border-bottom: 2px solid #2d6cdf; text-align: center;
    }
    .event-label:first-child { margin-top: 0; }

    .section-title { font-size: 0.9rem; font-weight: 700; color: #1a1a2e; margin: 16px 0 8px; }
  </style>
</head>
<body>

<h1>${pageTitle}</h1>
<p class="subtitle">${pageSubtitle}</p>

<div class="cat-tabs" id="cat-tabs">
${catTabsHtml}</div>

${categories.map((c, ci) => {
  const catId = `cat${ci}`;
  const clubs = [...new Set(c.gymnasts.map(g => g.club))].sort();
  const appCols = c.apparatus;

  return `
<div class="cat-content${ci === 0 ? ' active' : ''}" id="${catId}">

  <div class="stats" id="${catId}-stats"></div>

  <div class="sub-tabs">
    <button class="sub-tab active" data-sub="${catId}-ind">Classement Individuel</button>
    <button class="sub-tab" data-sub="${catId}-viz">Visualisation Ecarts</button>
    <button class="sub-tab" data-sub="${catId}-team">Pivot par Equipe</button>
    <button class="sub-tab" data-sub="${catId}-club">Pivot par Club</button>
  </div>

  <!-- Individual -->
  <div class="sub-content active" id="${catId}-ind">
    <div class="controls">
      <label>Recherche :</label>
      <input type="text" data-search="${catId}" placeholder="Nom, prénom, club...">
      <label>Club :</label>
      <select data-filter-club="${catId}"><option value="">Tous</option>${clubs.map(cl => `<option value="${cl}">${cl}</option>`).join('')}</select>
      <button class="reset-btn" data-reset="${catId}">Reset</button>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th data-sort="${catId}" data-col="rank">Pos.<span class="arrow"></span></th>
          <th data-sort="${catId}" data-col="lastname">Nom<span class="arrow"></span></th>
          <th data-sort="${catId}" data-col="firstname">Prénom<span class="arrow"></span></th>
          <th data-sort="${catId}" data-col="club">Club<span class="arrow"></span></th>
          ${appCols.map(a => `<th data-sort="${catId}" data-col="${a}">${a.replace('Barres asymétriques','Barres')}<span class="arrow"></span></th>`).join('')}
          <th data-sort="${catId}" data-col="total">Total<span class="arrow"></span></th>
        </tr></thead>
        <tbody id="${catId}-tbody"></tbody>
      </table>
    </div>
  </div>

  <!-- Viz -->
  <div class="sub-content" id="${catId}-viz">
    <div class="viz-wrap">
      <h3>${c.label} — Ecarts de performance (Total)</h3>
      <p class="viz-hint">Chaque point = une gymnaste positionnée selon son score. La distance reflete l'ecart reel. Cliquez un club dans la legende pour filtrer.</p>
      <div id="${catId}-timeline" style="position:relative;height:50px;margin:40px 48px 0;"></div>
      <div id="${catId}-axis" class="tl-axis" style="margin-top:6px"></div>
      <div style="height:28px"></div>
      <div class="viz-legend" id="${catId}-legend"></div>
    </div>
    <div class="viz-wrap">
      <h3>Par agrès</h3>
      ${appCols.map(a => `<div class="swim-lane"><span class="swim-lane-label">${a.replace('Barres asymétriques','Barres')}</span><div class="swim-lane-track" id="${catId}-lane-${a.replace(/\\s+/g,'_')}"></div></div>`).join('')}
      <div id="${catId}-lanes-axis" class="tl-axis" style="margin-top:6px"></div>
      <div style="height:28px"></div>
    </div>
    <div class="viz-wrap">
      <h3>Plus grands ecarts entre gymnastes consecutives</h3>
      <div class="table-wrap"><table><thead><tr><th>Entre</th><th>Au-dessus</th><th>Score</th><th>En-dessous</th><th>Score</th><th>Ecart</th><th style="min-width:100px">Visu.</th></tr></thead><tbody id="${catId}-gaps"></tbody></table></div>
    </div>
  </div>

  <!-- Team pivot -->
  <div class="sub-content" id="${catId}-team">
    <div class="viz-wrap">
      <h3>Classement par equipe</h3>
      <p class="viz-hint">Cliquez sur une equipe pour voir le detail de ses gymnastes.</p>
      <div class="table-wrap">
        <table><thead><tr>
          <th>Pos.</th><th>Equipe</th><th>Gym.</th><th>Total Equipe</th><th>Moy. Ind.</th><th>Meilleure</th><th>Ecart</th>
        </tr></thead><tbody id="${catId}-team-body"></tbody></table>
      </div>
    </div>
    <div class="viz-wrap">
      <h3>Etendue des scores par equipe</h3>
      <div id="${catId}-team-viz"></div>
    </div>
  </div>

  <!-- Club pivot -->
  <div class="sub-content" id="${catId}-club">
    <div class="viz-wrap">
      <h3>Moyenne par club</h3>
      <div class="table-wrap">
        <table><thead><tr>
          <th>Club</th><th>Gym.</th><th>Moy. Total</th><th>Meilleur</th>
          ${appCols.map(a => `<th>Moy. ${a.replace('Barres asymétriques','Barres')}</th>`).join('')}
        </tr></thead><tbody id="${catId}-club-body"></tbody></table>
      </div>
    </div>
  </div>

</div>`;
}).join('\n')}

<div class="tl-tooltip" id="tooltip"></div>

<script>
const CATEGORIES = ${JSON.stringify(categories)};
const CLUB_COLORS = ${JSON.stringify(CLUB_COLORS)};
const tooltip = document.getElementById('tooltip');

function showTT(e, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = 'block';
  tooltip.style.left = Math.min(e.clientX + 12, window.innerWidth - 260) + 'px';
  tooltip.style.top = (e.clientY - 8) + 'px';
}
function hideTT() { tooltip.style.display = 'none'; }

function pct(v, min, max) { return ((v - min) / (max - min)) * 100; }

// Category tabs
document.querySelectorAll('.cat-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.cat-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('cat' + tab.dataset.cat).classList.add('active');
  });
});

// Sub tabs
document.querySelectorAll('.sub-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const parent = tab.parentElement;
    parent.querySelectorAll('.sub-tab').forEach(t => t.classList.remove('active'));
    const catContent = parent.parentElement;
    catContent.querySelectorAll('.sub-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.sub).classList.add('active');
  });
});

// Initialize each category
CATEGORIES.forEach((cat, ci) => {
  const catId = 'cat' + ci;
  const data = cat.gymnasts;
  const apps = cat.apparatus;
  const appMax = {};
  apps.forEach(a => { appMax[a] = Math.max(...data.map(g => g.scores[a] || 0)); });
  const totalMax = Math.max(...data.map(g => g.total));
  const clubs = [...new Set(data.map(g => g.club))].sort();

  let sortCol = 'total', sortDir = 'desc', searchText = '', clubFilter = '';
  let activeClubViz = null;

  // Stats
  function updateStats(filtered) {
    const el = document.getElementById(catId + '-stats');
    const avg = filtered.length ? filtered.reduce((s, g) => s + g.total, 0) / filtered.length : 0;
    const best = filtered.length ? Math.max(...filtered.map(g => g.total)) : 0;
    el.innerHTML = \`<div class="stat-card"><div class="val">\${filtered.length}</div><div class="lbl">Gymnastes</div></div>
      <div class="stat-card"><div class="val">\${best.toFixed(3)}</div><div class="lbl">Meilleur</div></div>
      <div class="stat-card"><div class="val">\${avg.toFixed(3)}</div><div class="lbl">Moyenne</div></div>
      <div class="stat-card"><div class="val">\${cat.teams.length}</div><div class="lbl">Equipes</div></div>\`;
  }

  function getVal(g, col) {
    if (col === 'rank' || col === 'total') return g.total;
    if (col === 'lastname') return g.lastname;
    if (col === 'firstname') return g.firstname;
    if (col === 'club') return g.club;
    return g.scores[col] || 0;
  }

  function renderTable() {
    let filtered = data.filter(g => {
      if (clubFilter && g.club !== clubFilter) return false;
      if (searchText) {
        const s = searchText.toLowerCase();
        if (!(g.lastname.toLowerCase().includes(s) || g.firstname.toLowerCase().includes(s) || g.club.toLowerCase().includes(s))) return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      let va = getVal(a, sortCol), vb = getVal(b, sortCol);
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    let rank = 1;
    filtered.forEach((g, i) => {
      if (i > 0 && getVal(filtered[i-1], sortCol) !== getVal(g, sortCol)) rank = i + 1;
      g._rank = rank;
    });
    updateStats(filtered);
    const medals = { 1: '🥇', 2: '🥈', 3: '🥉' };
    const tbody = document.getElementById(catId + '-tbody');
    tbody.innerHTML = filtered.map(g => \`<tr>
      <td class="rank">\${medals[g._rank] || g._rank}</td>
      <td><strong>\${g.lastname}</strong></td><td>\${g.firstname}</td><td>\${g.club}</td>
      \${apps.map(a => { const v = g.scores[a] || 0; return \`<td class="num bar-cell"><div class="bar" style="width:\${(v/appMax[a])*100}%"></div><span>\${v.toFixed(3)}</span></td>\`; }).join('')}
      <td class="num total bar-cell"><div class="bar" style="width:\${(g.total/totalMax)*100}%;background:rgba(45,108,223,0.12)"></div><span>\${g.total.toFixed(3)}</span></td>
    </tr>\`).join('');
    document.querySelectorAll(\`th[data-sort="\${catId}"]\`).forEach(th => {
      th.classList.remove('sorted-asc', 'sorted-desc');
      if (th.dataset.col === sortCol) th.classList.add(sortDir === 'asc' ? 'sorted-asc' : 'sorted-desc');
    });
  }

  document.querySelectorAll(\`th[data-sort="\${catId}"]\`).forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.col;
      if (sortCol === col) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else { sortCol = col; sortDir = ['lastname','firstname','club'].includes(col) ? 'asc' : 'desc'; }
      renderTable();
    });
  });
  const searchEl = document.querySelector(\`[data-search="\${catId}"]\`);
  const filterEl = document.querySelector(\`[data-filter-club="\${catId}"]\`);
  if (searchEl) searchEl.addEventListener('input', e => { searchText = e.target.value; renderTable(); });
  if (filterEl) filterEl.addEventListener('change', e => { clubFilter = e.target.value; renderTable(); });
  const resetEl = document.querySelector(\`[data-reset="\${catId}"]\`);
  if (resetEl) resetEl.addEventListener('click', () => {
    searchText = ''; clubFilter = ''; sortCol = 'total'; sortDir = 'desc';
    if (searchEl) searchEl.value = '';
    if (filterEl) filterEl.value = '';
    renderTable();
  });

  // Visualization - Total timeline
  function renderViz() {
    const sorted = [...data].sort((a, b) => b.total - a.total);
    const min = Math.floor(sorted[sorted.length-1].total);
    const max = Math.ceil(sorted[0].total);
    const container = document.getElementById(catId + '-timeline');
    container.innerHTML = '';
    sorted.forEach((g, i) => {
      const x = pct(g.total, min, max);
      const dot = document.createElement('div');
      dot.className = 'tl-dot';
      dot.style.cssText = \`left:\${x}%;top:50%;background:\${CLUB_COLORS[g.club]||'#888'}\`;
      if (activeClubViz && g.club !== activeClubViz) dot.style.opacity = '0.12';
      const rank = i + 1;
      const gap = i > 0 ? (sorted[i-1].total - g.total).toFixed(3) : null;
      dot.addEventListener('mouseenter', e => {
        let h = \`<div style="font-weight:700">\${g.firstname} \${g.lastname}</div><div style="color:#aab;font-size:0.7rem">\${g.club}</div><div style="color:#7bf;font-weight:700;margin-top:3px">Total: \${g.total.toFixed(3)}</div><div style="color:#fc6;font-size:0.7rem">Position: \${rank}</div>\`;
        if (gap) h += \`<div style="color:#f99;font-size:0.7rem">-\${gap} vs précédente</div>\`;
        showTT(e, h);
      });
      dot.addEventListener('mousemove', e => { tooltip.style.left = Math.min(e.clientX+12,window.innerWidth-260)+'px'; tooltip.style.top=(e.clientY-8)+'px'; });
      dot.addEventListener('mouseleave', hideTT);
      container.appendChild(dot);
    });
    // Axis
    const axisEl = document.getElementById(catId + '-axis');
    axisEl.innerHTML = '';
    for (let v = Math.ceil(min); v <= Math.floor(max); v++) {
      const x = pct(v, min, max);
      axisEl.innerHTML += \`<div class="tl-tick" style="left:\${x}%"></div><div class="tl-tick-label" style="left:\${x}%">\${v}</div>\`;
    }

    // Per-apparatus lanes
    let gMin = Infinity, gMax = -Infinity;
    data.forEach(g => apps.forEach(a => { gMin = Math.min(gMin, g.scores[a]||0); gMax = Math.max(gMax, g.scores[a]||0); }));
    gMin = Math.floor(gMin); gMax = Math.ceil(gMax);
    apps.forEach(a => {
      const track = document.getElementById(catId + '-lane-' + a.replace(/\\s+/g, '_'));
      if (!track) return;
      track.innerHTML = '';
      const s2 = [...data].sort((x, y) => (y.scores[a]||0) - (x.scores[a]||0));
      s2.forEach((g, i) => {
        const v = g.scores[a] || 0;
        const x = pct(v, gMin, gMax);
        const dot = document.createElement('div');
        dot.className = 'tl-dot';
        dot.style.cssText = \`left:\${x}%;background:\${CLUB_COLORS[g.club]||'#888'}\`;
        if (activeClubViz && g.club !== activeClubViz) dot.style.opacity = '0.12';
        dot.addEventListener('mouseenter', e => showTT(e, \`<div style="font-weight:700">\${g.firstname} \${g.lastname}</div><div style="color:#aab;font-size:0.7rem">\${g.club}</div><div style="color:#7bf;font-weight:700;margin-top:3px">\${a}: \${v.toFixed(3)}</div><div style="color:#fc6;font-size:0.7rem">Rang \${a}: \${i+1}</div>\`));
        dot.addEventListener('mousemove', e => { tooltip.style.left = Math.min(e.clientX+12,window.innerWidth-260)+'px'; tooltip.style.top=(e.clientY-8)+'px'; });
        dot.addEventListener('mouseleave', hideTT);
        track.appendChild(dot);
      });
    });
    const lanesAxis = document.getElementById(catId + '-lanes-axis');
    if (lanesAxis) {
      lanesAxis.innerHTML = '';
      for (let v = Math.ceil(gMin); v <= Math.floor(gMax); v++) {
        const x = pct(v, gMin, gMax);
        lanesAxis.innerHTML += \`<div class="tl-tick" style="left:\${x}%"></div><div class="tl-tick-label" style="left:\${x}%">\${v}</div>\`;
      }
    }

    // Gaps table
    const gaps = [];
    for (let i = 1; i < sorted.length; i++) gaps.push({ i, gap: sorted[i-1].total - sorted[i].total, a: sorted[i-1], b: sorted[i] });
    gaps.sort((a, b) => b.gap - a.gap);
    const maxGap = gaps[0]?.gap || 1;
    document.getElementById(catId + '-gaps').innerHTML = gaps.slice(0, 8).map(g => {
      const color = g.gap > 1 ? '#e74c3c' : g.gap > 0.5 ? '#f39c12' : '#2ecc71';
      return \`<tr><td class="num">\${g.i}-\${g.i+1}</td><td><strong>\${g.a.lastname}</strong> \${g.a.firstname}</td><td class="num">\${g.a.total.toFixed(3)}</td><td><strong>\${g.b.lastname}</strong> \${g.b.firstname}</td><td class="num">\${g.b.total.toFixed(3)}</td><td class="num" style="font-weight:700;color:\${color}">-\${g.gap.toFixed(3)}</td><td><div class="gap-bar-bg"><div class="gap-bar-fill" style="width:\${(g.gap/maxGap)*100}%;background:\${color}"></div></div></td></tr>\`;
    }).join('');

    // Legend
    const legend = document.getElementById(catId + '-legend');
    legend.innerHTML = '';
    clubs.forEach(c => {
      const item = document.createElement('div');
      item.className = 'viz-legend-item' + (activeClubViz && activeClubViz !== c ? ' dimmed' : '');
      item.innerHTML = \`<div class="viz-legend-dot" style="background:\${CLUB_COLORS[c]||'#888'}"></div>\${c}\`;
      item.addEventListener('click', () => { activeClubViz = activeClubViz === c ? null : c; renderViz(); });
      legend.appendChild(item);
    });
  }

  // Team pivot
  function renderTeamPivot() {
    const teamMap = {};
    data.forEach(g => {
      const key = g.club + '|' + g.team;
      if (!teamMap[key]) teamMap[key] = { club: g.club, team: g.team, members: [] };
      teamMap[key].members.push(g);
    });
    let teams = Object.entries(teamMap).map(([key, t]) => {
      t.members.sort((a, b) => b.total - a.total);
      const official = cat.teams.find(tt => tt.club === t.club && tt.label === t.team);
      const officialTotal = official ? official.total : t.members.slice(0, 3).reduce((s, g) => s + g.total, 0);
      const avg = t.members.reduce((s, g) => s + g.total, 0) / t.members.length;
      const best = t.members[0].total;
      const worst = t.members[t.members.length - 1].total;
      return { key, ...t, officialTotal, avg, best, worst, spread: best - worst };
    });
    teams.sort((a, b) => b.officialTotal - a.officialTotal);
    const expanded = new Set();
    const medals = { 0: '🥇', 1: '🥈', 2: '🥉' };

    function build() {
      const tbody = document.getElementById(catId + '-team-body');
      let html = '';
      teams.forEach((t, idx) => {
        const isExp = expanded.has(t.key);
        html += \`<tr class="team-row \${isExp?'expanded':''}" data-tkey="\${t.key}"><td class="rank">\${medals[idx]||idx+1}</td><td><strong>\${t.club}</strong> — \${t.team}</td><td class="num">\${t.members.length}</td><td class="num total">\${t.officialTotal.toFixed(3)}</td><td class="num">\${t.avg.toFixed(3)}</td><td class="num">\${t.best.toFixed(3)}</td><td class="num">\${t.spread.toFixed(3)}</td></tr>\`;
        t.members.forEach((g, mi) => {
          html += \`<tr class="member-row \${isExp?'':'member-hidden'}" data-tparent="\${t.key}"><td>\${mi+1}</td><td>\${mi<3?'⭐ ':''}<strong>\${g.lastname}</strong> \${g.firstname}</td><td></td><td class="num" style="\${mi<3?'font-weight:700':'color:#aaa'}">\${g.total.toFixed(3)}</td><td class="num" style="font-size:0.7rem;color:#888">\${apps.map(a => a.replace('Barres asymétriques','B').replace('Poutre','P').replace('Saut','S').replace('Sol','So').substring(0,2)+':'+((g.scores[a]||0).toFixed(1))).join(' ')}</td><td></td><td></td></tr>\`;
        });
      });
      tbody.innerHTML = html;
      tbody.querySelectorAll('.team-row').forEach(row => {
        row.addEventListener('click', () => { const k = row.dataset.tkey; if (expanded.has(k)) expanded.delete(k); else expanded.add(k); build(); });
      });
    }
    build();

    // Team viz
    const allTotals = data.map(g => g.total);
    const minI = Math.floor(Math.min(...allTotals));
    const maxI = Math.ceil(Math.max(...allTotals));
    const viz = document.getElementById(catId + '-team-viz');
    let vhtml = '';
    teams.forEach((t, idx) => {
      const color = CLUB_COLORS[t.club] || '#888';
      const left = pct(t.worst, minI, maxI);
      const right = pct(t.best, minI, maxI);
      vhtml += \`<div class="team-bar-row"><div class="team-bar-label">\${idx+1}. \${t.club} \${t.team}</div><div class="team-bar-track"><div class="team-bar-range" style="left:\${left}%;width:\${right-left}%;background:\${color}"></div>\`;
      t.members.forEach(g => { vhtml += \`<div class="team-bar-dot" style="left:\${pct(g.total,minI,maxI)}%;background:\${color}" title="\${g.firstname} \${g.lastname}: \${g.total.toFixed(3)}"></div>\`; });
      vhtml += \`</div><div class="team-bar-val">\${t.officialTotal.toFixed(3)}</div></div>\`;
    });
    vhtml += \`<div class="team-bar-row"><div class="team-bar-label"></div><div style="flex:1;position:relative;height:18px">\`;
    for (let v = Math.ceil(minI); v <= Math.floor(maxI); v += 2) { vhtml += \`<span style="position:absolute;left:\${pct(v,minI,maxI)}%;transform:translateX(-50%);font-size:0.6rem;color:#aaa">\${v}</span>\`; }
    vhtml += '</div><div class="team-bar-val"></div></div>';
    viz.innerHTML = vhtml;
  }

  // Club pivot
  function renderClubPivot() {
    const clubMap = {};
    data.forEach(g => { if (!clubMap[g.club]) clubMap[g.club] = []; clubMap[g.club].push(g); });
    let rows = Object.entries(clubMap).map(([club, members]) => {
      const avg = (fn) => members.reduce((s, g) => s + fn(g), 0) / members.length;
      return { club, count: members.length, avgTotal: avg(g => g.total), best: Math.max(...members.map(g => g.total)), appAvg: apps.map(a => avg(g => g.scores[a] || 0)) };
    });
    rows.sort((a, b) => b.avgTotal - a.avgTotal);
    document.getElementById(catId + '-club-body').innerHTML = rows.map(r => \`<tr><td><strong>\${r.club}</strong></td><td class="num">\${r.count}</td><td class="num"><strong>\${r.avgTotal.toFixed(3)}</strong></td><td class="num">\${r.best.toFixed(3)}</td>\${r.appAvg.map(v => \`<td class="num">\${v.toFixed(3)}</td>\`).join('')}</tr>\`).join('');
  }

  renderTable();
  renderViz();
  renderTeamPivot();
  renderClubPivot();
});
</script>
</body>
</html>`;

fs.writeFileSync('gym_rueil_all.html', html);
console.log('\\nGenerated gym_rueil_all.html');
