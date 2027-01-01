import { getDelegationHistory, getSnapshotMapFromDate, getSnapshotMapForMonths } from './core/GraphQueries.js';
import { displayDelegationHistory, displayBlockTimestampMap } from './cli/ConsoleOutputs.js';
import 'dotenv/config';

const wallet = process.env.WALLET_ADDRESS.toString().toLowerCase();
const apiKey = process.env.GRAPH_API_KEY;
const dailySnapshotDate = process.env.DAILY_SNAPSHOT_DATE ? process.env.DAILY_SNAPSHOT_DATE : '2026-12-12';
const monthlySnapshots = process.env.NUMBER_OF_MONTHS ? parseInt(process.env.NUMBER_OF_MONTHS) : null;

async function main() {
  let delegationHistory;
  try {
    console.time('Blocksuche');
    const snapshotMap = monthlySnapshots 
      ? await getSnapshotMapForMonths(apiKey, monthlySnapshots) 
      : await getSnapshotMapFromDate(apiKey, dailySnapshotDate);
    console.timeEnd('Blocksuche');

    displayBlockTimestampMap(snapshotMap);

    console.time('Graph-Query');
    delegationHistory = await getDelegationHistory(wallet, apiKey, snapshotMap);
    console.timeEnd('Graph-Query');

    // console.log(JSON.stringify(delegationHistory, null, 2));
  } catch (error) {
    console.error('Error fetching data:', error);
  }

  const numDelegations = delegationHistory ? delegationHistory.today.length : 0;
  if (numDelegations === 0) {
    console.log('No delegations found.');
    return;
  }

  for (let indexerIndex = 0; indexerIndex < numDelegations; indexerIndex++) {
    displayDelegationHistory(delegationHistory, indexerIndex);
  }
}

main();