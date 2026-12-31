const { fetchData } = require('./GraphQueries');
const { calcStake } = require('./GraphCalculations');
require("dotenv").config({ quiet: true });

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;

async function main() {
  let data;
  try {
    data = await fetchData(wallet, apiKey);
    // console.log(JSON.stringify(data, null, 2));
    // console.log(data);
  } catch (error) {
    console.error('Error fetching data:', error);
  }

  const numDelegations = data ? data.tag_0.length : 0;
  if (numDelegations === 0) {
    console.log('No delegations found.');
    return;
  }

  for (let indexerIndex = 0; indexerIndex < numDelegations; indexerIndex++) {
    const indexerName = data ? data.tag_0[indexerIndex].indexer.id : 'N/A'; console.log(`Indexer: ${indexerName}`);
    console.table(data ? Object.entries(data).map(([label, stakes]) => {
      const stake = stakes[indexerIndex];
      return {
        label,
        ...calcStake(stake)
      };
    }) : []);
  }
}

main();