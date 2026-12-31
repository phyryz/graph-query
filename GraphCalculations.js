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

module.exports = {
  calcStake
};