import { queryGraph } from './GraphQueries.js';
import { getDailySnapshots, getDailySnapshotsFromDate } from './DailySnapshots.js';
import { buildHistoryQuery } from './HistoryQuery.js';

const SUBGRAPH_ENDPOINT =
  'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const STORAGE_KEY_CONFIG = 'grt_delegation_config_v1';
const STORAGE_KEY_CACHE = 'grt_block_cache_v1';
const SECONDS_PER_DAY = 86400;

// DOM-Elemente
const form = document.getElementById('config-form');
const apiKeyInput = document.getElementById('api-key');
const toggleKeyBtn = document.getElementById('toggle-key');
const walletInput = document.getElementById('wallet');
const rangeModeSelect = document.getElementById('range-mode');
const daysField = document.getElementById('days-field');
const daysInput = document.getElementById('days');
const dateField = document.getElementById('date-field');
const startDateInput = document.getElementById('start-date');
const alignUtcCheckbox = document.getElementById('align-utc');
const submitBtn = document.getElementById('submit-btn');
const clearCredsBtn = document.getElementById('clear-creds-btn');
const clearCacheBtn = document.getElementById('clear-cache-btn');
const statusEl = document.getElementById('status');
const resultsSection = document.getElementById('results');
const summaryEl = document.getElementById('summary');
const rangeInfoEl = document.getElementById('range-info');
const rewardsBody = document.getElementById('rewards-body');
const dailyDetails = document.getElementById('daily-details');
const dailyBody = document.getElementById('daily-body');

// --- Hilfsfunktionen ---

function toUtcDateKey(timestampSeconds) {
  return new Date(timestampSeconds * 1000).toISOString().slice(0, 10);
}

function snapshotDateLabel(snapshot) {
  return snapshot.date || toUtcDateKey(snapshot.timestamp);
}

function shortenAddress(address) {
  if (!address || address.length < 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function formatNumber(value, digits = 4, showSign = false) {
  const safe = Math.abs(value) < Math.pow(10, -digits) / 2 ? 0 : value;
  const formatted = new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
  return showSign && safe > 0 ? `+${formatted}` : formatted;
}

function setStatus(message, type = '') {
  statusEl.textContent = message;
  statusEl.className = type ? `status ${type}` : 'status';
}

// --- Einstellungen im localStorage ---

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
  } catch (error) {
    console.warn('Konnte Einstellungen nicht im localStorage speichern:', error);
  }
}

function toggleRangeFields() {
  const isDateMode = rangeModeSelect.value === 'date';
  daysField.hidden = isDateMode;
  dateField.hidden = !isDateMode;
}

// --- Browser-Cache-Adapter für core.js ---

const browserCache = {
  async load() {
    let seed = {};
    try {
      const res = await fetch('./block-cache.json');
      if (res.ok) {
        const parsed = await res.json();
        if (parsed && typeof parsed === 'object') seed = parsed;
      }
    } catch {
      // Keine statische block-cache.json vorhanden -> ignorieren
    }

    let local = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') local = parsed;
      }
    } catch {
      // Defekter oder gesperrter localStorage -> leer weitermachen
    }

    return { ...seed, ...local };
  },

  async save(cache) {
    try {
      const sorted = Object.fromEntries(
        Object.entries(cache).sort(([a], [b]) => b.localeCompare(a))
      );
      localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify(sorted));
    } catch (error) {
      console.warn('Konnte Block-Cache nicht speichern:', error);
    }
  },
};

// --- Berechnung der Reward-Zuflüsse (inkl. realizedRewards bei Undelegationen) ---

function calcStake(stake) {
  const shares = Number(stake.shareAmount) / 1e18;
  const personalRate = Number(stake.personalExchangeRate);
  const poolRate = Number(stake.indexer.delegationExchangeRate);
  const realized =
    stake.realizedRewards != null ? Number(stake.realizedRewards) / 1e18 : 0;

  const kostenbasis = shares * personalRate;
  const aktuellerWert = shares * poolRate;
  const unrealized = aktuellerWert - kostenbasis;

  return { shares, personalRate, poolRate, realized, kostenbasis, aktuellerWert, unrealized };
}

function evaluateRange(newestStakes = [], oldestStakes = []) {
  const vorherMap = new Map(
    oldestStakes.map((s) => [s.indexer.id, calcStake(s)])
  );
  const heuteMap = new Map(
    newestStakes.map((s) => [s.indexer.id, calcStake(s)])
  );

  const rows = [];

  for (const [id, heute] of heuteMap) {
    const vorher = vorherMap.get(id);
    const deltaRealized = vorher ? heute.realized - vorher.realized : heute.realized;

    // Komplett inaktive Alt-Positionen ohne Veränderung ausblenden
    const isInactive =
      heute.shares === 0 &&
      (!vorher || vorher.shares === 0) &&
      Math.abs(deltaRealized) < 1e-9;
    if (isInactive) continue;

    const zuflussZeitraumGRT = vorher
      ? (heute.unrealized - vorher.unrealized) + deltaRealized
      : heute.unrealized + heute.realized;

    const nachgelegtGRT = vorher
      ? heute.kostenbasis - vorher.kostenbasis
      : heute.kostenbasis;

    rows.push({
      indexer: id,
      kostenbasisGRT: heute.kostenbasis,
      aktuellerWertGRT: heute.aktuellerWert,
      nachgelegtGRT,
      unrealizedGesamtGRT: heute.unrealized,
      zuflussZeitraumGRT,
      kursDelta: vorher ? heute.poolRate - vorher.poolRate : null,
    });
  }

  // Höchster Zufluss zuerst
  rows.sort((a, b) => b.zuflussZeitraumGRT - a.zuflussZeitraumGRT);
  return rows;
}

// --- Rendering (sicher über textContent statt innerHTML) ---

function makeCell(text, className = '', title = '') {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  if (title) td.title = title;
  return td;
}

function deltaClass(value, digits = 4) {
  const threshold = Math.pow(10, -digits) / 2;
  if (value >= threshold) return 'pos';
  if (value <= -threshold) return 'neg';
  return '';
}

function renderSummary(rows) {
  summaryEl.replaceChildren();

  const totalKostenbasis = rows.reduce((sum, r) => sum + r.kostenbasisGRT, 0);
  const totalWert = rows.reduce((sum, r) => sum + r.aktuellerWertGRT, 0);
  const totalUnrealized = rows.reduce((sum, r) => sum + r.unrealizedGesamtGRT, 0);
  const totalZufluss = rows.reduce((sum, r) => sum + r.zuflussZeitraumGRT, 0);

  const items = [
    { label: 'Gesamt-Kostenbasis', value: `${formatNumber(totalKostenbasis, 2)} GRT`, cls: '' },
    { label: 'Aktueller Wert', value: `${formatNumber(totalWert, 4)} GRT`, cls: '' },
    { label: 'Unrealized gesamt', value: `${formatNumber(totalUnrealized, 4, true)} GRT`, cls: deltaClass(totalUnrealized) },
    { label: 'Zufluss im Zeitraum', value: `${formatNumber(totalZufluss, 4, true)} GRT`, cls: deltaClass(totalZufluss) },
  ];

  for (const item of items) {
    const box = document.createElement('div');
    box.className = 'kpi';

    const label = document.createElement('div');
    label.className = 'kpi-label';
    label.textContent = item.label;

    const value = document.createElement('div');
    value.className = `kpi-value ${item.cls}`.trim();
    value.textContent = item.value;

    box.append(label, value);
    summaryEl.append(box);
  }
}

function renderIndexerTable(rows) {
  rewardsBody.replaceChildren();

  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = makeCell(
      'Keine aktiven Delegationen für diese Wallet im abgefragten Zeitraum gefunden.',
      'empty-row'
    );
    td.colSpan = 7;
    tr.append(td);
    rewardsBody.append(tr);
    return;
  }

  for (const row of rows) {
    const tr = document.createElement('tr');

    tr.append(
      makeCell(shortenAddress(row.indexer), 'indexer-addr', row.indexer),
      makeCell(formatNumber(row.kostenbasisGRT, 2), 'num'),
      makeCell(formatNumber(row.nachgelegtGRT, 2, true), 'num'),
      makeCell(formatNumber(row.aktuellerWertGRT, 4), 'num'),
      makeCell(formatNumber(row.unrealizedGesamtGRT, 4, true), `num ${deltaClass(row.unrealizedGesamtGRT)}`),
      makeCell(formatNumber(row.zuflussZeitraumGRT, 4, true), `num ${deltaClass(row.zuflussZeitraumGRT)}`),
      makeCell(
        row.kursDelta === null ? '–' : formatNumber(row.kursDelta, 6, true),
        `num ${row.kursDelta === null ? '' : deltaClass(row.kursDelta, 6)}`
      )
    );

    rewardsBody.append(tr);
  }
}

function renderDailyTable(orderedSnapshots, data) {
  dailyBody.replaceChildren();

  if (orderedSnapshots.length < 2) {
    dailyDetails.hidden = true;
    return;
  }

  dailyDetails.hidden = false;

  for (let i = 0; i < orderedSnapshots.length - 1; i++) {
    const newer = orderedSnapshots[i];
    const older = orderedSnapshots[i + 1];
    const rows = evaluateRange(data[newer.label], data[older.label]);

    const sumNachgelegt = rows.reduce((sum, r) => sum + r.nachgelegtGRT, 0);
    const sumZufluss = rows.reduce((sum, r) => sum + r.zuflussZeitraumGRT, 0);
    const sumWert = rows.reduce((sum, r) => sum + r.aktuellerWertGRT, 0);

    const tr = document.createElement('tr');
    tr.append(
      makeCell(`${snapshotDateLabel(older)} → ${snapshotDateLabel(newer)}`),
      makeCell(formatNumber(sumNachgelegt, 2, true), 'num'),
      makeCell(formatNumber(sumZufluss, 4, true), `num ${deltaClass(sumZufluss)}`),
      makeCell(formatNumber(sumWert, 4), 'num')
    );
    dailyBody.append(tr);
  }
}

// --- Hauptablauf ---

async function handleSubmit(event) {
  event.preventDefault();

  const apiKey = apiKeyInput.value.trim();
  const wallet = walletInput.value.trim().toLowerCase();
  const rangeMode = rangeModeSelect.value;
  const days = Number(daysInput.value);
  const startDate = startDateInput.value;
  const alignToUtc = alignUtcCheckbox.checked;

  if (!apiKey) {
    setStatus('Bitte einen Graph API-Key eingeben.', 'error');
    return;
  }

  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    setStatus(
      'Bitte eine gültige Arbitrum-Adresse eingeben (0x gefolgt von 40 Hex-Zeichen).',
      'error'
    );
    return;
  }

  if (rangeMode === 'days' && (!Number.isInteger(days) || days < 1 || days > 90)) {
    setStatus('Bitte eine Tagesanzahl zwischen 1 und 90 wählen.', 'error');
    return;
  }

  if (rangeMode === 'date' && !startDate) {
    setStatus('Bitte ein Startdatum auswählen.', 'error');
    return;
  }

  // Eingaben lokal speichern, damit sie beim nächsten Besuch schon ausgefüllt sind
  saveConfig({ apiKey, wallet, rangeMode, days, startDate, alignToUtc });

  submitBtn.disabled = true;
  setStatus('Lade aktuellen Subgraph-Stand …');

  try {
    const metaData = await queryGraph(
      SUBGRAPH_ENDPOINT,
      '{ _meta { block { number timestamp } } }',
      apiKey
    );

    if (!metaData?._meta?.block) {
      throw new Error('Subgraph hat keinen _meta-Block zurückgegeben.');
    }

    const latest = {
      number: Number(metaData._meta.block.number),
      timestamp: Number(metaData._meta.block.timestamp),
    };

    setStatus('Ermittle passende Arbitrum-Blöcke (mit Cache) …');
    const tBlocksStart = performance.now();

    const snapshots =
      rangeMode === 'date'
        ? await getDailySnapshotsFromDate(latest, startDate, alignToUtc, browserCache)
        : await getDailySnapshots(latest, days, alignToUtc, browserCache);

    const blocksMs = Math.round(performance.now() - tBlocksStart);

    if (!snapshots || snapshots.length === 0) {
      throw new Error('Es wurden keine Snapshots ermittelt.');
    }

    setStatus('Frage Delegationsdaten vom Graph Gateway ab …');
    const tGraphStart = performance.now();

    const query = buildHistoryQuery(wallet, snapshots);
    const data = await queryGraph(SUBGRAPH_ENDPOINT, query, apiKey);

    const graphMs = Math.round(performance.now() - tGraphStart);

    // Sicher absteigend nach Zeitstempel sortieren (neuester Snapshot zuerst)
    const ordered = [...snapshots].sort((a, b) => b.timestamp - a.timestamp);
    const newest = ordered[0];
    const oldest = ordered[ordered.length - 1];

    const summaryRows = evaluateRange(data[newest.label], data[oldest.label]);

    renderSummary(summaryRows);
    renderIndexerTable(summaryRows);
    renderDailyTable(ordered, data);

    rangeInfoEl.textContent =
      `Zeitraum: ${snapshotDateLabel(oldest)} (Block ${oldest.number}) bis ` +
      `${snapshotDateLabel(newest)} (Block ${newest.number}) · ${ordered.length} Snapshots`;

    resultsSection.hidden = false;
    setStatus(
      `Fertig! Blocksuche: ${blocksMs} ms · Graph-Query: ${graphMs} ms`,
      'ok'
    );
  } catch (error) {
    console.error(error);
    setStatus(`Fehler: ${error.message || error}`, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// --- Initialisierung ---

function init() {
  const saved = loadConfig();

  if (saved.apiKey) apiKeyInput.value = saved.apiKey;
  if (saved.wallet) walletInput.value = saved.wallet;
  if (saved.rangeMode === 'days' || saved.rangeMode === 'date') {
    rangeModeSelect.value = saved.rangeMode;
  }
  if (saved.days) daysInput.value = String(saved.days);
  if (saved.startDate) {
    startDateInput.value = saved.startDate;
  } else {
    startDateInput.value = toUtcDateKey(Math.floor(Date.now() / 1000) - 7 * SECONDS_PER_DAY);
  }
  if (typeof saved.alignToUtc === 'boolean') {
    alignUtcCheckbox.checked = saved.alignToUtc;
  }

  toggleRangeFields();

  rangeModeSelect.addEventListener('change', toggleRangeFields);

  toggleKeyBtn.addEventListener('click', () => {
    const isHidden = apiKeyInput.type === 'password';
    apiKeyInput.type = isHidden ? 'text' : 'password';
    toggleKeyBtn.textContent = isHidden ? 'Verbergen' : 'Zeigen';
  });

  clearCredsBtn.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY_CONFIG);
    apiKeyInput.value = '';
    walletInput.value = '';
    resultsSection.hidden = true;
    setStatus('Gespeicherte Zugangsdaten wurden aus diesem Browser entfernt.');
  });

  clearCacheBtn.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY_CACHE);
    setStatus(
      'Lokaler Block-Cache geleert. Eine eingecheckte block-cache.json bleibt als Basis erhalten.'
    );
  });

  form.addEventListener('submit', handleSubmit);
}

init();