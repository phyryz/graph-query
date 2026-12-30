const { request, gql } = require('graphql-request');
require('dotenv').config();

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;

const endpoint = 'https://gateway.thegraph.com/api/subgraphs/id/DZz4kDTdmzWLWsV373w2bSmoar3umKKH9y82SUKr5qmp';

const headers = {
  Authorization: `Bearer ${apiKey}`,
};

const query = `{
  heute: delegatedStakes(  
    where: { delegator: "${wallet}" }
  ) {
    shareAmount
    personalExchangeRate
    indexer { id delegationExchangeRate }
  }
  vor_7_tagen: delegatedStakes(  
    block: { number: 532975528 }
    where: { delegator: "${wallet}" }
  ) {
    shareAmount
    personalExchangeRate
    indexer { id delegationExchangeRate }
  }
}`;

// console.log(headers);
// console.log(query);

async function fetchData() {
  return await request(endpoint, query, {}, headers);
}

// Wei-String (18 Nachkommastellen) in normale GRT-/Share-Zahl umrechnen
const toDecimal = (raw) => Number(raw) / 1e18;

function calcStake(stake) {
  const shares = toDecimal(stake.shareAmount);
  const personalRate = Number(stake.personalExchangeRate);
  const poolRate = Number(stake.indexer.delegationExchangeRate);

  const kostenbasis = shares * personalRate;
  const aktuellerWert = shares * poolRate;
  const unrealized = aktuellerWert - kostenbasis;

  return { shares, poolRate, kostenbasis, aktuellerWert, unrealized };
}

async function main() {
  let data;
  try {
    data = await fetchData();
    console.log(data);
  } catch (error) {
    console.error('Error fetching data:', error);
  }
  
  // Vorherige Stände per Indexer-ID nachschlagbar machen
  const vorherMap = new Map(data.vor_7_tagen.map((stake) => [stake.indexer.id, calcStake(stake)]));
  const auswertung = data.heute.map((stake) => {
    const id = stake.indexer.id;
    const heute = calcStake(stake);
    const vorher = vorherMap.get(id);

    // Wenn vor 7 Tagen noch keine Delegation an diesen Indexer bestand
    const zuflussRewards = vorher
      ? heute.unrealized - vorher.unrealized
      : heute.unrealized;

    const nachgelegt = vorher
      ? heute.kostenbasis - vorher.kostenbasis
      : heute.kostenbasis;

    return {
      indexer: id,
      kostenbasisGRT: Number(heute.kostenbasis.toFixed(2)),
      aktuellerWertGRT: Number(heute.aktuellerWert.toFixed(4)),
      nachgelegtGRT: Number(nachgelegt.toFixed(2)),
      unrealizedGesamtGRT: Number(heute.unrealized.toFixed(4)),
      zuflussZeitraumGRT: Number(zuflussRewards.toFixed(4)),
      kursDelta: vorher
        ? Number((heute.poolRate - vorher.poolRate).toFixed(6))
        : null,
    };
  });

  console.table(auswertung);
}

main();