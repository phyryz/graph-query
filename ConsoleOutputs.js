const { calcStake } = require('./GraphCalculations');

function displayBlockTimestampMap(blockTimestampMap) {
  console.table(
    blockTimestampMap.map((s) => ({
      label: s.label,
      block: s.number,
      timeUTC: new Date(s.timestamp * 1000).toISOString(),
    }))
  );
}

function displayDelegationHistory(delegationHistory, indexerIndex) {
  const indexerName = delegationHistory ? delegationHistory.tag_0[indexerIndex].indexer.id : 'N/A'; console.log(`Indexer: ${indexerName}`);
  console.table(delegationHistory ? Object.entries(delegationHistory).map(([label, stakes]) => {
    const stake = stakes[indexerIndex];
    return {
      label,
      ...calcStake(stake)
    };
  }) : []);
}

module.exports = {
  displayBlockTimestampMap,
  displayDelegationHistory
};