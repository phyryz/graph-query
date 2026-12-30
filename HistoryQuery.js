function buildHistoryQuery(wallet, snapshots) {
  const cleanWallet = wallet.trim().toLowerCase();
  const blocks = snapshots.map(({ label, number }) => `
    ${label}: delegatedStakes(
      block: { number: ${number} }
      where: { delegator: "${cleanWallet}" }
    ) {
      shareAmount
      personalExchangeRate
      realizedRewards
      indexer {
        id
        delegationExchangeRate
      }
    }
  `);

  return `{ ${blocks.join('\n')} }`;
}

module.exports = {
  buildHistoryQuery
};