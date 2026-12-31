const { getDelegationHistory, getDailySnapshotMap } = require('./GraphQueries');
const { displayDelegationHistory, displayBlockTimestampMap } = require('./ConsoleOutputs');
require("dotenv").config({ quiet: true });

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;

async function main() {
  let delegationHistory;
  try {
    const dailySnapshotMap = await getDailySnapshotMap(apiKey);

    displayBlockTimestampMap(dailySnapshotMap);

    delegationHistory = await getDelegationHistory(wallet, apiKey, dailySnapshotMap);

    // console.log(JSON.stringify(delegationHistory, null, 2));
  } catch (error) {
    console.error('Error fetching data:', error);
  }

  const numDelegations = delegationHistory ? delegationHistory.tag_0.length : 0;
  if (numDelegations === 0) {
    console.log('No delegations found.');
    return;
  }

  for (let indexerIndex = 0; indexerIndex < numDelegations; indexerIndex++) {
    displayDelegationHistory(delegationHistory, indexerIndex);
  }
}

main();