function calcStake(stake) {
  const shares = Number(stake.shareAmount) / 1e18;
  const personalRate = Number(stake.personalExchangeRate);
  const poolRate = Number(stake.indexer.delegationExchangeRate);
  const realized =
    stake.realizedRewards != null ? Number(stake.realizedRewards) / 1e18 : 0;

  const kostenbasis = shares * personalRate;
  const aktuellerWert = shares * poolRate;
  const unrealized = aktuellerWert - kostenbasis;

  return { shares, personalRate, poolRate, realized, kostenbasis, aktuellerWert, unrealized };
}

export function evaluateRange(newestStakes = [], oldestStakes = []) {
  const vorherMap = new Map(
    oldestStakes.map((s) => [s.indexer.id, calcStake(s)])
  );
  const heuteMap = new Map(
    newestStakes.map((s) => [s.indexer.id, calcStake(s)])
  );

  const rows = [];

  for (const [id, heute] of heuteMap) {
    const vorher = vorherMap.get(id);
    const deltaRealized = vorher ? heute.realized - vorher.realized : heute.realized;

    // Komplett inaktive Alt-Positionen ohne Veränderung ausblenden
    const isInactive =
      heute.shares === 0 &&
      (!vorher || vorher.shares === 0) &&
      Math.abs(deltaRealized) < 1e-9;
    if (isInactive) continue;

    const zuflussZeitraumGRT = vorher
      ? (heute.unrealized - vorher.unrealized) + deltaRealized
      : heute.unrealized + heute.realized;

    const nachgelegtGRT = vorher
      ? heute.kostenbasis - vorher.kostenbasis
      : heute.kostenbasis;

    rows.push({
      indexer: id,
      kostenbasisGRT: heute.kostenbasis,
      aktuellerWertGRT: heute.aktuellerWert,
      nachgelegtGRT,
      unrealizedGesamtGRT: heute.unrealized,
      zuflussZeitraumGRT,
      kursDelta: vorher ? heute.poolRate - vorher.poolRate : null,
    });
  }

  // Höchster Zufluss zuerst
  rows.sort((a, b) => b.zuflussZeitraumGRT - a.zuflussZeitraumGRT);
  return rows;
}