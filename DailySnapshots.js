const { findBlockAtTimestamp } = require('./BlockNavigator');

const SECONDS_PER_DAY = 86400;

/**
 * Wandelt "YYYY-MM-DD" oder ein Date-Objekt sicher in einen UTC-Unix-Timestamp (Sekunden) um.
 */
function parseStartDateToUtcSeconds(startDate) {
  if (startDate instanceof Date) {
    if (Number.isNaN(startDate.getTime())) {
      throw new Error('Ungültiges Date-Objekt als startDate.');
    }
    return Math.floor(startDate.getTime() / 1000);
  }

  if (typeof startDate === 'string') {
    const trimmed = startDate.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) {
      throw new Error('Bitte startDate im Format "YYYY-MM-DD" angeben (z. B. "2026-12-01").');
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcMs = Date.UTC(year, month - 1, day);
    const check = new Date(utcMs);

    // Fängt ungültige Kalenderdaten wie "2026-02-30" ab (JS würde sonst still auf den 2. März springen)
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      throw new Error(`Ungültiges Kalenderdatum: "${trimmed}".`);
    }

    return Math.floor(utcMs / 1000);
  }

  throw new Error('startDate muss ein String ("YYYY-MM-DD") oder ein Date-Objekt sein.');
}

/**
 * Variante von getDailySnapshots mit festem Startdatum statt Tagesanzahl.
 * - startDate: String im Format "YYYY-MM-DD" (UTC) oder Date-Objekt
 * - alignToUtcMidnight = true  -> feste 00:00-UTC-Schnitte (ideal für Verläufe/CSV)
 * - alignToUtcMidnight = false -> gleitende 24h-Fenster ab aktuellem Subgraph-Stand
 */
async function getDailySnapshotsFromDate(latest, startDate, alignToUtcMidnight = false) {
  let startTimestamp = parseStartDateToUtcSeconds(startDate);

  if (alignToUtcMidnight) {
    // Rundet auf 00:00 UTC ab, falls ein Date-Objekt mit Uhrzeit übergeben wurde
    startTimestamp = Math.floor(startTimestamp / SECONDS_PER_DAY) * SECONDS_PER_DAY;
  }

  const baseTimestamp = alignToUtcMidnight
    ? Math.floor(latest.timestamp / SECONDS_PER_DAY) * SECONDS_PER_DAY
    : latest.timestamp;

  if (startTimestamp > baseTimestamp) {
    throw new Error('startDate liegt nach dem aktuellen Snapshot-Zeitpunkt.');
  }

  const days = Math.floor((baseTimestamp - startTimestamp) / SECONDS_PER_DAY);

  return getDailySnapshots(latest, days, alignToUtcMidnight);
}

/**
 * Erzeugt Snapshots für heute (tag_0) und die letzten `days` Tage.
 * alignToUtcMidnight = true  -> feste 00:00-UTC-Schnitte (ideal für Verläufe/CSV)
 * alignToUtcMidnight = false -> gleitende 24h-Fenster ab aktuellem Subgraph-Stand
 */
async function getDailySnapshots(latest, days = 7, alignToUtcMidnight = false) {
  const snapshots = [];
  let upperBound = latest;

  if (!alignToUtcMidnight) {
    snapshots.push({ label: 'tag_0', ...latest });
  }

  const startDay = alignToUtcMidnight ? 0 : 1;
  const baseTimestamp = alignToUtcMidnight
    ? Math.floor(latest.timestamp / SECONDS_PER_DAY) * SECONDS_PER_DAY
    : latest.timestamp;

  for (let d = startDay; d <= days; d++) {
    const targetTimestamp = baseTimestamp - d * SECONDS_PER_DAY;
    const block = await findBlockAtTimestamp(targetTimestamp, upperBound);
    snapshots.push({ label: `tag_${d}`, ...block });
    upperBound = block;
  }

  return snapshots;
}

module.exports = {
  getDailySnapshots,
  getDailySnapshotsFromDate
};