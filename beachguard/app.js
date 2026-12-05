/* Beachguard – Online-Ansicht
 *
 * Datenquelle: JSON-Dateien im Format von data/README.md.
 * Standard ist der Ordner data/ neben dieser Seite. Eine andere Quelle
 * (z. B. eine API, die dieselben Dateien ausliefert) lässt sich per
 * CONFIG.dataBase oder per URL-Parameter ?data=https://… setzen.
 */
const CONFIG = {
  dataBase: new URLSearchParams(location.search).get('data') || 'data/',
  refreshMinutes: 5,
  staleMinutes: 90,          // ab dann gilt ein Messwert als veraltet
  tz: 'Europe/Berlin',
};

const base = CONFIG.dataBase.endsWith('/') ? CONFIG.dataBase : CONFIG.dataBase + '/';
const $ = (id) => document.getElementById(id);
const fmtNum = (v, d = 1) => (v == null || Number.isNaN(v)) ? '–'
  : v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtTime = (t) => t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: CONFIG.tz });
const fmtDay = (t) => t.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: CONFIG.tz });

/* ---------- Bewertungen ---------- */
function uvLevel(uv) {            // WHO-Skala
  if (uv == null) return null;
  if (uv < 3) return { t: 'niedrig', c: '#16794c', hint: 'Kein Schutz nötig' };
  if (uv < 6) return { t: 'mäßig', c: '#ca8a04', hint: 'Sonnencreme, Mittags Schatten' };
  if (uv < 8) return { t: 'hoch', c: '#ea580c', hint: 'Schutz nötig, 11–15 Uhr meiden' };
  if (uv < 11) return { t: 'sehr hoch', c: '#dc2626', hint: 'Mittags drinnen bleiben' };
  return { t: 'extrem', c: '#7e22ce', hint: 'Sonne meiden' };
}
function waterFeel(t) {
  if (t == null) return '';
  if (t < 10) return 'eisig – nur für Abgehärtete';
  if (t < 15) return 'sehr kalt';
  if (t < 18) return 'frisch';
  if (t < 21) return 'angenehm';
  return 'warm';
}
function waveLevel(cm) {
  if (cm == null) return null;
  if (cm < 30) return { t: 'ruhig', c: '#16794c' };
  if (cm < 60) return { t: 'leichter Wellengang', c: '#ca8a04' };
  if (cm < 100) return { t: 'bewegt', c: '#ea580c' };
  return { t: 'starker Seegang', c: '#dc2626' };
}
const pill = (l) => l ? `<span class="pill" style="background:${l.c}">${l.t}</span>` : '';

/* ---------- Daten laden ---------- */
async function getJSON(name) {
  const r = await fetch(base + name, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.json();
}
const toDate = (ts) => typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts);

/* Beispieldaten werden so verschoben, dass der letzte Wert "jetzt" ist. */
function prepare(doc) {
  const hist = (doc.history && doc.history.length ? doc.history : [doc.latest]).filter(Boolean)
    .map((p) => ({ ...p, t: toDate(p.ts) })).sort((a, b) => a.t - b.t);
  let latest = doc.latest ? { ...doc.latest, t: toDate(doc.latest.ts) } : hist[hist.length - 1];
  if (doc.demo && latest) {
    const shift = Math.floor((Date.now() - latest.t) / 9e5) * 9e5;   // auf 15 min gerundet
    hist.forEach((p) => { p.t = new Date(+p.t + shift); });
    latest = { ...latest, t: new Date(+latest.t + shift) };
  }
  return { ...doc, latest, history: hist };
}

/* ---------- Darstellung ---------- */
const SERIES = [
  { key: 'water_temp_c', minSpan: 2, label: 'Wasser', unit: '°C', d: 1, color: '#1479b8' },
  { key: 'air_temp_c', minSpan: 4, label: 'Luft', unit: '°C', d: 1, color: '#ea580c' },
  { key: 'wave_height_cm', minSpan: 20, label: 'Wellen', unit: 'cm', d: 0, color: '#0e7490' },
  { key: 'water_level_cm', minSpan: 20, label: 'Wasserstand', unit: 'cm', d: 0, color: '#4f46e5' },
  { key: 'uv_index', minSpan: 2, label: 'UV', unit: '', d: 1, color: '#ca8a04', min0: true },
  { key: 'air_rh_pct', minSpan: 20, label: 'Feuchte', unit: '%', d: 0, color: '#0891b2' },
];
const state = { stations: [], doc: null, series: 'water_temp_c', hours: 24 };

function renderCards(p) {
  const uv = uvLevel(p.uv_index), wave = waveLevel(p.wave_height_cm);
  const lvl = p.water_level_cm;
  const cards = [
    { k: '🌡️ Luft', v: fmtNum(p.air_temp_c), u: '°C', s: p.air_rh_pct != null ? `Feuchte ${fmtNum(p.air_rh_pct, 0)} %` : '' },
    { k: '☀️ UV-Index', v: fmtNum(p.uv_index), u: '', s: uv ? `${pill(uv)} ${uv.hint}` : '' },
    { k: '🌊 Wellenhöhe', v: fmtNum(p.wave_height_cm, 0), u: 'cm', s: pill(wave) },
    { k: '📏 Wasserstand', v: lvl == null ? '–' : (lvl > 0 ? '+' : '') + fmtNum(lvl, 0), u: 'cm',
      s: lvl == null ? '' : 'gegenüber Mittelwasser' },
  ].filter((c) => c.v !== '–');
  $('cards').innerHTML = cards.map((c) =>
    `<div class="card"><div class="k">${c.k}</div><div class="v">${c.v}<small>${c.u}</small></div><div class="s">${c.s}</div></div>`
  ).join('');
}

function renderTech(doc) {
  const p = doc.latest, st = doc.station || {};
  const pct = p.battery_pct;
  const bc = pct == null ? '#94a3b8' : pct > 50 ? '#16794c' : pct > 20 ? '#ca8a04' : '#dc2626';
  const rows = [
    ['Standort', `${st.location || '–'}${st.lat ? `<br><a href="https://www.openstreetmap.org/?mlat=${st.lat}&mlon=${st.lon}#map=15/${st.lat}/${st.lon}" target="_blank" rel="noopener">Karte</a>` : ''}`],
    ['Akku', pct == null && p.battery_v == null ? '–' :
      `${pct != null ? fmtNum(pct, 0) + ' %' : ''}${p.battery_v != null ? ` · ${fmtNum(p.battery_v, 2)} V` : ''}` +
      (pct != null ? `<div class="bar"><i style="width:${Math.max(3, Math.min(100, pct))}%;background:${bc}"></i></div>` : '')],
    ['Solar', p.solar_mw != null ? `${fmtNum(p.solar_mw / 1000, 2)} W` : p.solar_v != null ? `${fmtNum(p.solar_v, 2)} V` : '–'],
    ['Funk (LTE-M)', p.rssi_dbm == null ? '–' : `${fmtNum(p.rssi_dbm, 0)} dBm`],
    ['Stations-ID', st.id || p.id || '–'],
  ];
  $('tech').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}

function renderHero(doc) {
  const p = doc.latest, st = doc.station || {};
  $('water').textContent = fmtNum(p.water_temp_c);
  $('place').textContent = [st.name, waterFeel(p.water_temp_c)].filter(Boolean).join(' · ');
  const ageMin = (Date.now() - p.t) / 6e4;
  const stamp = $('stamp');
  stamp.textContent = `Stand ${fmtDay(p.t)}, ${fmtTime(p.t)} Uhr`;
  stamp.classList.toggle('stale', ageMin > CONFIG.staleMinutes);
  if (ageMin > CONFIG.staleMinutes) stamp.textContent += ' (veraltet)';
  // Trend Wasser: Vergleich mit Wert vor ~3 h
  const ago = doc.history.filter((h) => h.t <= p.t - 3 * 36e5).pop();
  const tr = $('trend');
  if (ago && ago.water_temp_c != null && p.water_temp_c != null) {
    const d = p.water_temp_c - ago.water_temp_c;
    tr.textContent = Math.abs(d) < 0.15 ? '→ gleichbleibend (3 h)' : `${d > 0 ? '↗' : '↘'} ${d > 0 ? '+' : ''}${fmtNum(d)} °C in 3 h`;
  } else tr.textContent = '';
}

function renderTabs() {
  const avail = SERIES.filter((s) => state.doc.history.some((h) => h[s.key] != null));
  if (!avail.find((s) => s.key === state.series) && avail.length) state.series = avail[0].key;
  $('tabs').innerHTML = avail.map((s) =>
    `<button role="tab" data-k="${s.key}" class="${s.key === state.series ? 'on' : ''}">${s.label}</button>`).join('');
}

function renderChart() {
  const el = $('chart');
  const s = SERIES.find((x) => x.key === state.series);
  const end = state.doc.latest.t;
  const pts = state.doc.history.filter((h) => h[s.key] != null && h.t > end - state.hours * 36e5);
  if (pts.length < 2) { el.innerHTML = '<p style="color:var(--muted)">Noch zu wenige Messwerte.</p>'; return; }
  const W = el.clientWidth || 600, H = el.clientHeight || 240, L = 40, R = 10, T = 14, B = 26;
  const t0 = +pts[0].t, t1 = +pts[pts.length - 1].t;
  let lo = Math.min(...pts.map((p) => p[s.key])), hi = Math.max(...pts.map((p) => p[s.key]));
  if (s.min0) lo = Math.min(0, lo);
  if (s.minSpan && hi - lo < s.minSpan) { const m = (hi + lo) / 2; lo = m - s.minSpan / 2; hi = m + s.minSpan / 2; }
  if (s.min0) lo = Math.max(0, Math.min(0, lo));
  const pad = (hi - lo) * 0.12 || 1; lo -= s.min0 && lo === 0 ? 0 : pad; hi += pad;
  const x = (t) => L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(+p.t).toFixed(1)},${y(p[s.key]).toFixed(1)}`).join('');
  const area = `${line}L${x(t1).toFixed(1)},${H - B}L${L},${H - B}Z`;
  // Achsen
  const yt = niceTicks(lo, hi, 4);
  const xt = []; const step = state.hours > 24 ? 12 : 6;
  const first = new Date(t0); first.setMinutes(0, 0, 0);
  for (let t = +first; t <= t1; t += 36e5) {
    const h = +hourFmt.formatToParts(new Date(t)).find((x) => x.type === 'hour').value % 24;
    if (t >= t0 && h % step === 0) xt.push({ t, lab: h === 0 ? fmtDay(new Date(t)) : `${h} Uhr` });
  }
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-label="${s.label} Verlauf">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".25"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>
    ${yt.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".1"/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".6">${fmtNum(v, Number.isInteger(v) ? 0 : 1)}</text>`).join('')}
    ${xt.map((o) => `<line x1="${x(o.t)}" x2="${x(o.t)}" y1="${T}" y2="${H - B}" stroke="currentColor" stroke-opacity=".07"/>
      <text x="${x(o.t)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".6">${o.lab}</text>`).join('')}
    <path d="${area}" fill="url(#g)"/>
    <path d="${line}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round"/>
    <line id="cx" y1="${T}" y2="${H - B}" stroke="currentColor" stroke-opacity=".35" visibility="hidden"/>
    <circle id="cd" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2" visibility="hidden"/>
  </svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), cx = el.querySelector('#cx'), cd = el.querySelector('#cd');
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * W / r.width;
    const tt = t0 + (px - L) / (W - L - R) * (t1 - t0);
    let best = pts[0]; for (const p of pts) if (Math.abs(p.t - tt) < Math.abs(best.t - tt)) best = p;
    const bx = x(+best.t), by = y(best[s.key]);
    cx.setAttribute('x1', bx); cx.setAttribute('x2', bx); cd.setAttribute('cx', bx); cd.setAttribute('cy', by);
    cx.setAttribute('visibility', 'visible'); cd.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.textContent = `${fmtTime(best.t)} Uhr · ${fmtNum(best[s.key], s.d)} ${s.unit}`;
    tip.style.left = `${Math.min(Math.max(bx * r.width / W, 70), r.width - 70)}px`;
  };
  const leave = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); cd.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', leave);
}

const hourFmt = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: CONFIG.tz });

function niceTicks(lo, hi, n) {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

function notice(html, err) {
  const n = $('notice'); n.hidden = !html; n.innerHTML = html || ''; n.classList.toggle('err', !!err);
}

/* ---------- Ablauf ---------- */
async function loadStation(id) {
  try {
    state.doc = prepare(await getJSON(`${encodeURIComponent(id)}.json`));
    if (!state.doc.latest) throw new Error('keine Messwerte');
    notice(state.doc.demo ? '<b>Beispieldaten:</b> Die Stationen sind noch im Aufbau. Die Werte hier sind simuliert und zeigen, wie die Ansicht später aussieht.' : '');
    renderHero(state.doc); renderCards(state.doc.latest); renderTech(state.doc); renderTabs(); renderChart();
  } catch (e) {
    notice(`Messwerte konnten nicht geladen werden (${e.message}). Bitte später erneut versuchen.`, true);
  }
}

async function init() {
  try {
    const idx = await getJSON('stations.json');
    state.stations = idx.stations || [];
  } catch (e) {
    notice(`Stationsliste konnte nicht geladen werden (${e.message}).`, true); return;
  }
  const sel = $('station');
  sel.innerHTML = state.stations.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
  const fromHash = decodeURIComponent(location.hash.slice(1));
  sel.value = state.stations.some((s) => s.id === fromHash) ? fromHash : (state.stations[0] || {}).id;
  sel.addEventListener('change', () => { location.hash = sel.value; });
  addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (id) { sel.value = id; loadStation(id); } });
  $('tabs').addEventListener('click', (e) => { const k = e.target.dataset.k; if (k) { state.series = k; renderTabs(); renderChart(); } });
  $('ranges').addEventListener('click', (e) => {
    const h = +e.target.dataset.h; if (!h) return; state.hours = h;
    [...$('ranges').children].forEach((b) => b.classList.toggle('on', b === e.target)); renderChart();
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => state.doc && renderChart(), 150); });
  setInterval(() => sel.value && loadStation(sel.value), CONFIG.refreshMinutes * 6e4);
  if (sel.value) loadStation(sel.value);
}
init();
