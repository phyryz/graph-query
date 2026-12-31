const { request } = require('graphql-request');
const { getDailySnapshots, getDailySnapshotsFromDate } = require('./DailySnapshots');
const { buildHistoryQuery } = require('./HistoryQuery');

const endpoint = 'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const headers = (apiKey) => ({
  Authorization: `Bearer ${apiKey}`,
});

async function getSubgraphMeta(apiKey) {
  const data = await request(
    endpoint,
    `{ _meta { block { number timestamp } } }`,
    {},
    headers(apiKey)
  );

  return {
    number: Number(data._meta.block.number),
    timestamp: Number(data._meta.block.timestamp),
  };
}

async function getDailySnapshotMap(apiKey, startDate = '2026-12-01') {
  const latestBlockMeta = await getSubgraphMeta(apiKey);
  return await getDailySnapshotsFromDate(latestBlockMeta, startDate, false);
}

async function getDelegationHistory(wallet, apiKey, dailySnapshotMap) {
  const query = buildHistoryQuery(wallet, dailySnapshotMap);
  return await request(endpoint, query, {}, headers(apiKey));
}

module.exports = {
  getDelegationHistory,
  getDailySnapshotMap
};