require("dotenv").config({ quiet: true });
const { request } = require('graphql-request');
const { buildHistoryQuery } = require('./HistoryQuery');
const { getDailySnapshots } = require('./DailySnapshots');

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;

const endpoint = 'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const headers = {
  Authorization: `Bearer ${apiKey}`,
};

async function fetchData() {
  const snapshots = await getDailySnapshots(endpoint, headers, 18, false);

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

// Wei-String (18 Nachkommastellen) in normale GRT-/Share-Zahl umrechnen
const toDecimal = (raw) => Number(raw) / 1e18;

function calcStake(stake) {
  const shares = stake ? toDecimal(stake.shareAmount) : 0;
  const personalRate = stake ? Number(stake.personalExchangeRate) : 0;
  const poolRate = stake ? Number(stake.indexer.delegationExchangeRate) : 0;

  const kostenbasis = Number((shares * personalRate).toFixed(9));
  const aktuellerWert = Number((shares * poolRate).toFixed(9));
  const unrealized = Number((aktuellerWert - kostenbasis).toFixed(9));

  return { shares, poolRate, kostenbasis, aktuellerWert, unrealized };
}

async function main() {
  let data;
  try {
    data = await fetchData();
    // console.log(JSON.stringify(data, null, 2));
    // console.log(data);
  } catch (error) {
    console.error('Error fetching data:', error);
  }

  const numDelegations = data ? data.tag_0.length : 0;
  for (I = 0; I < numDelegations; I++) {
    const indexerName = data ? data.tag_0[I].indexer.id : 'N/A'; console.log(`Indexer: ${indexerName}`);
    console.table(data ? Object.entries(data).map(([label, stakes]) => {
      const stake = stakes[I];
      return {
        label,
        ...calcStake(stake)
      };
    }) : []);
  }
}

main();