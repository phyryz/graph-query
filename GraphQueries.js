require("dotenv").config({ quiet: true });
const { request } = require('graphql-request');
const { getDailySnapshots } = require('./DailySnapshots');
const { buildHistoryQuery } = require('./HistoryQuery');

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;

const endpoint = 'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const headers = {
  Authorization: `Bearer ${apiKey}`,
};

async function getSubgraphMeta() {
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

async function fetchData() {
  const latest = await getSubgraphMeta(endpoint, headers);
  const snapshots = await getDailySnapshots(latest, 18, false);

  console.table(
    snapshots.map((s) => ({
      label: s.label,
      block: s.number,
      zeitUTC: new Date(s.timestamp * 1000).toISOString(),
    }))
  );

  const query = buildHistoryQuery(wallet, snapshots);

  return await request(endpoint, query, {}, headers);
}

module.exports = {
  fetchData
};