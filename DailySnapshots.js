const { request } = require('graphql-request');
const { findBlockAtTimestamp } = require('./BlockNavigator');

async function getSubgraphMeta(endpoint, headers) {
  const data = await request(
    endpoint,
    `{ _meta { block { number timestamp } } }`,
    {},
    headers
  );
  return {
    number: Number(data._meta.block.number),
    timestamp: Number(data._meta.block.timestamp),
  };
}

/**
 * Erzeugt Snapshots für heute (tag_0) und die letzten `days` Tage.
 * alignToUtcMidnight = true  -> feste 00:00-UTC-Schnitte (ideal für Verläufe/CSV)
 * alignToUtcMidnight = false -> gleitende 24h-Fenster ab aktuellem Subgraph-Stand
 */
async function getDailySnapshots(endpoint, headers, days = 7, alignToUtcMidnight = false) {
  const latest = await getSubgraphMeta(endpoint, headers);
  const snapshots = [];
  let upperBound = latest;

  if (!alignToUtcMidnight) {
    snapshots.push({ label: 'tag_0', ...latest });
  }

  const startDay = alignToUtcMidnight ? 0 : 1;
  const baseTimestamp = alignToUtcMidnight
    ? Math.floor(latest.timestamp / 86400) * 86400
    : latest.timestamp;

  for (let d = startDay; d <= days; d++) {
    const targetTimestamp = baseTimestamp - d * 86400;
    const block = await findBlockAtTimestamp(targetTimestamp, upperBound);
    snapshots.push({ label: `tag_${d}`, ...block });
    upperBound = block;
  }

  return snapshots;
}

module.exports = {
  getDailySnapshots
};