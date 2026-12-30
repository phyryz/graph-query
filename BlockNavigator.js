const ARBITRUM_RPC = 'https://arb1.arbitrum.io/rpc';

async function getBlockByNumber(blockNumber) {
  const res = await fetch(ARBITRUM_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_getBlockByNumber',
      // false = nur Block-Header (inkl. timestamp), keine Transaktionen
      params: [`0x${blockNumber.toString(16)}`, false],
    }),
  });

  if (!res.ok) {
    throw new Error(`RPC HTTP-Fehler: ${res.status}`);
  }

  const json = await res.json();
  if (json.error || !json.result) {
    throw new Error(`RPC-Fehler bei Block ${blockNumber}: ${JSON.stringify(json.error)}`);
  }

  return {
    number: parseInt(json.result.number, 16),
    timestamp: parseInt(json.result.timestamp, 16),
  };
}

/**
 * Findet den letzten Block, dessen timestamp kleiner oder gleich targetTimestamp ist.
 */
async function findBlockAtTimestamp(targetTimestamp, latestBlock) {
  if (targetTimestamp >= latestBlock.timestamp) {
    return latestBlock;
  }

  // Arbitrum One: grob ~4 Blöcke/Sek., Startfenster mit Puffer (×5)
  const secondsBack = latestBlock.timestamp - targetTimestamp;
  let stepBack = Math.max(1000, Math.ceil(secondsBack * 5));

  let high = latestBlock;
  let low = await getBlockByNumber(Math.max(0, latestBlock.number - stepBack));

  // Falls low noch zu neu ist, Fenster verdoppeln
  while (low.timestamp > targetTimestamp && low.number > 0) {
    high = low;
    stepBack *= 2;
    low = await getBlockByNumber(Math.max(0, high.number - stepBack));
  }

  if (low.timestamp >= targetTimestamp) {
    return low;
  }

  // Geklemmte Interpolationssuche im engen Intervall [low, high]
  while (low.number + 1 < high.number) {
    const timeSpan = high.timestamp - low.timestamp;
    let midNumber;

    if (timeSpan > 0) {
      const ratio = (targetTimestamp - low.timestamp) / timeSpan;
      const clampedRatio = Math.min(0.95, Math.max(0.05, ratio));
      midNumber = Math.floor(low.number + (high.number - low.number) * clampedRatio);
    } else {
      midNumber = Math.floor((low.number + high.number) / 2);
    }

    // Rundungsschutz für garantierten Fortschritt
    if (midNumber <= low.number) midNumber = low.number + 1;
    if (midNumber >= high.number) midNumber = high.number - 1;

    const mid = await getBlockByNumber(midNumber);
    if (mid.timestamp === targetTimestamp) return mid;
    if (mid.timestamp < targetTimestamp) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return low;
}

module.exports = {
  findBlockAtTimestamp,
};