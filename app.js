import { queryGraph } from './core/GraphQueries.js';
import { getDailySnapshots, getDailySnapshotsFromDate, getMonthlySnapshots } from './core/DailySnapshots.js';
import { buildHistoryQuery } from './core/HistoryQuery.js';
import { browserCache } from './web/BrowserCacheAdapter.js';
import { saveConfig, loadConfig } from './web/LocalStorageConfig.js';
import { evaluateRange } from './core/GraphCalculations.js';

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
const monthsField = document.getElementById('months-field');
const monthsInput = document.getElementById('months');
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
const exportCsvBtn = document.getElementById('export-csv-btn');

// Hält die zuletzt geladenen Verlaufsdaten für den CSV-Download bereit
let lastDailyExport = null;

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

function toggleRangeFields() {
  const isDateMode = rangeModeSelect.value === 'date';
  const isDaysMode = rangeModeSelect.value === 'days';
  const isMonthsMode = rangeModeSelect.value === 'months';
  daysField.hidden = !isDaysMode;
  dateField.hidden = !isDateMode;
  monthsField.hidden = !isMonthsMode;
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

function buildDailyEntries(orderedSnapshots, data) {
  const entries = [];

  for (let i = 0; i < orderedSnapshots.length - 1; i++) {
    const newer = orderedSnapshots[i];
    const older = orderedSnapshots[i + 1];
    const rows = evaluateRange(data[newer.label], data[older.label]);

    // Feste Indexer-Reihenfolge über alle Tage hinweg
    rows.sort((a, b) => a.indexer.localeCompare(b.indexer));

    entries.push({
      fromDate: snapshotDateLabel(older),
      toDate: snapshotDateLabel(newer),
      fromBlock: older.number,
      toBlock: newer.number,
      rows,
      sumKostenbasis: rows.reduce((sum, r) => sum + r.kostenbasisGRT, 0),
      sumNachgelegt: rows.reduce((sum, r) => sum + r.nachgelegtGRT, 0),
      sumZufluss: rows.reduce((sum, r) => sum + r.zuflussZeitraumGRT, 0),
      sumUnrealized: rows.reduce((sum, r) => sum + r.unrealizedGesamtGRT, 0),
      sumWert: rows.reduce((sum, r) => sum + r.aktuellerWertGRT, 0),
    });
  }

  return entries;
}

function formatCsvNumber(value, digits = 6) {
  if (value == null || !Number.isFinite(value)) return '';
  const rounded = Math.abs(value) < Math.pow(10, -digits) / 2 ? 0 : value;
  // Deutsches Tabellenformat: Dezimalkomma ohne Tausenderpunkte
  return rounded.toFixed(digits).replace('.', ',');
}

function escapeCsvField(value) {
  let str = String(value ?? '');
  // Schutz vor Formel-Injektion bei Textfeldern (echte Zahlen wie "-12,34" bleiben unverändert)
  if (/^[=+\-@\t\r]/.test(str) && !/^-?\d+(?:[.,]\d+)?$/.test(str)) {
    str = `'${str}`;
  }
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportDailyCsv() {
  if (!lastDailyExport || lastDailyExport.entries.length === 0) return;

  const { entries, oldestDate, newestDate, wallet } = lastDailyExport;

  const header = [
    'von_datum_utc',
    'bis_datum_utc',
    'block_start',
    'block_ende',
    'typ',
    'indexer',
    'kostenbasis_grt',
    'nachgelegt_grt',
    'zufluss_grt',
    'unrealized_gesamt_grt',
    'wert_ende_grt',
    'kurs_delta',
  ];

  const lines = [header.map(escapeCsvField).join(';')];

  for (const entry of entries) {
    // 1. Summenzeile
    lines.push(
      [
        entry.fromDate,
        entry.toDate,
        entry.fromBlock,
        entry.toBlock,
        'summe',
        '',
        formatCsvNumber(entry.sumKostenbasis, 6),
        formatCsvNumber(entry.sumNachgelegt, 6),
        formatCsvNumber(entry.sumZufluss, 6),
        formatCsvNumber(entry.sumUnrealized, 6),
        formatCsvNumber(entry.sumWert, 6),
        '',
      ]
        .map(escapeCsvField)
        .join(';')
    );

    // 2. Detailzeilen pro Indexer (volle Adresse für Excel-Filter / Pivot)
    for (const row of entry.rows) {
      lines.push(
        [
          entry.fromDate,
          entry.toDate,
          entry.fromBlock,
          entry.toBlock,
          'indexer',
          row.indexer,
          formatCsvNumber(row.kostenbasisGRT, 6),
          formatCsvNumber(row.nachgelegtGRT, 6),
          formatCsvNumber(row.zuflussZeitraumGRT, 6),
          formatCsvNumber(row.unrealizedGesamtGRT, 6),
          formatCsvNumber(row.aktuellerWertGRT, 6),
          formatCsvNumber(row.kursDelta, 6),
        ]
          .map(escapeCsvField)
          .join(';')
      );
    }
  }

  // \uFEFF = UTF-8-BOM, damit Excel Umlaute und Kodierung direkt richtig erkennt
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const walletTag = wallet ? `${wallet.slice(0, 6)}_` : '';
  const filename = `grt-rewards-verlauf_${walletTag}${oldestDate}_bis_${newestDate}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();

  // Kurze Verzögerung, damit der Browser den Download sicher starten kann
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`CSV exportiert: ${filename}`, 'ok');
}

function renderDailyTable(orderedSnapshots, data, wallet = '') {
  dailyBody.replaceChildren();

  if (orderedSnapshots.length < 2) {
    lastDailyExport = null;
    exportCsvBtn.disabled = true;
    dailyDetails.hidden = true;
    return;
  }

  const entries = buildDailyEntries(orderedSnapshots, data);
  lastDailyExport = {
    entries,
    oldestDate: snapshotDateLabel(orderedSnapshots[orderedSnapshots.length - 1]),
    newestDate: snapshotDateLabel(orderedSnapshots[0]),
    wallet,
  };
  exportCsvBtn.disabled = false;
  dailyDetails.hidden = false;

  entries.forEach((entry, i) => {
    const hasDetails = entry.rows.length > 0;
    const rangeLabel = `${entry.fromDate} → ${entry.toDate}`;

    // 1. Summenzeile
    const summaryRow = document.createElement('tr');
    summaryRow.className = hasDetails
      ? 'daily-summary-row is-toggleable'
      : 'daily-summary-row';

    const firstCell = document.createElement('td');
    let toggleBtn = null;

    if (hasDetails) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'daily-toggle-btn';
      toggleBtn.setAttribute('aria-expanded', 'false');

      const icon = document.createElement('span');
      icon.className = 'daily-toggle-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '▸';

      const text = document.createElement('span');
      text.textContent = rangeLabel;

      toggleBtn.append(icon, text);
      firstCell.append(toggleBtn);
    } else {
      firstCell.textContent = rangeLabel;
    }

    summaryRow.append(
      firstCell,
      makeCell(formatNumber(entry.sumNachgelegt, 2, true), 'num'),
      makeCell(formatNumber(entry.sumZufluss, 4, true), `num ${deltaClass(entry.sumZufluss)}`),
      makeCell(formatNumber(entry.sumWert, 4), 'num')
    );
    dailyBody.append(summaryRow);

    // 2. Detailzeilen pro Indexer (standardmäßig eingeklappt)
    const detailRows = [];
    const detailIds = [];

    entry.rows.forEach((row, j) => {
      const detailId = `daily-detail-${i}-${j}`;
      detailIds.push(detailId);

      const detailRow = document.createElement('tr');
      detailRow.id = detailId;
      detailRow.className = 'daily-indexer-row';
      detailRow.hidden = true;
      detailRow.append(
        makeCell(
          `↳ ${shortenAddress(row.indexer)}`,
          'indexer-addr daily-indexer-cell',
          row.indexer
        ),
        makeCell(formatNumber(row.nachgelegtGRT, 2, true), 'num'),
        makeCell(
          formatNumber(row.zuflussZeitraumGRT, 4, true),
          `num ${deltaClass(row.zuflussZeitraumGRT)}`
        ),
        makeCell(formatNumber(row.aktuellerWertGRT, 4), 'num')
      );
      dailyBody.append(detailRow);
      detailRows.push(detailRow);
    });

    if (toggleBtn) {
      toggleBtn.setAttribute('aria-controls', detailIds.join(' '));
      summaryRow.addEventListener('click', () => {
        const nextExpanded = toggleBtn.getAttribute('aria-expanded') !== 'true';
        toggleBtn.setAttribute('aria-expanded', String(nextExpanded));
        for (const detailRow of detailRows) {
          detailRow.hidden = !nextExpanded;
        }
      });
    }
  });
}

// --- Hauptablauf ---

async function handleSubmit(event) {
  event.preventDefault();

  const apiKey = apiKeyInput.value.trim();
  const wallet = walletInput.value.trim().toLowerCase();
  const rangeMode = rangeModeSelect.value;
  const months = Number(monthsInput.value);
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

    const snapshots = rangeMode === 'months'
        ? await getMonthlySnapshots(latest, months, false)
        :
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
    renderDailyTable(ordered, data, wallet);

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
    lastDailyExport = null;
    exportCsvBtn.disabled = true;
    setStatus(
      'Lokaler Block-Cache geleert. Eine eingecheckte block-cache.json bleibt als Basis erhalten.'
    );
  });

  exportCsvBtn.addEventListener('click', exportDailyCsv);

  form.addEventListener('submit', handleSubmit);
}

init();