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

export {
  displayBlockTimestampMap,
  displayDelegationHistory
};