import { getDailySnapshots, getDailySnapshotsFromDate, getMonthlySnapshots } from './DailySnapshots.js';
import { buildHistoryQuery } from './HistoryQuery.js';

const endpoint = 'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const headers = (apiKey) => ({
  Authorization: `Bearer ${apiKey}`,
});

export async function queryGraph(endpoint, query, apiKey) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Gateway HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function getSubgraphMeta(apiKey) {
  const data = await queryGraph(
    endpoint,
    `{ _meta { block { number timestamp } } }`, 
    apiKey
  );

  return {
    number: Number(data._meta.block.number),
    timestamp: Number(data._meta.block.timestamp),
  };
}

export async function getSnapshotMapFromDate(apiKey, startDate = '2026-12-01') {
  const latestBlockMeta = await getSubgraphMeta(apiKey);
  return await getDailySnapshotsFromDate(latestBlockMeta, startDate, false);
}

export async function getSnapshotMapForDays(apiKey, numberOfDays = 7) {
  const latestBlockMeta = await getSubgraphMeta(apiKey);
  return await getDailySnapshots(latestBlockMeta, numberOfDays, false);
}

export async function getSnapshotMapForMonths(apiKey, numberOfMonths = 3) {
  const latestBlockMeta = await getSubgraphMeta(apiKey);
  return await getMonthlySnapshots(latestBlockMeta, numberOfMonths, false);
}

export async function getDelegationHistory(wallet, apiKey, dailySnapshotMap) {
  const query = buildHistoryQuery(wallet, dailySnapshotMap);
  return await queryGraph(endpoint, query, apiKey);
}