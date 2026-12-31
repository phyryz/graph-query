const { request } = require('graphql-request');
const { getDailySnapshots } = require('./DailySnapshots');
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

async function fetchData(wallet, apiKey) {
  const latest = await getSubgraphMeta(apiKey);
  const snapshots = await getDailySnapshots(latest, 18, false);

  console.table(
    snapshots.map((s) => ({
      label: s.label,
      block: s.number,
      timeUTC: new Date(s.timestamp * 1000).toISOString(),
    }))
  );

  const query = buildHistoryQuery(wallet, snapshots);

  return await request(endpoint, query, {}, headers(apiKey));
}

module.exports = {
  fetchData
};