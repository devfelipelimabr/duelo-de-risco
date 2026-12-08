export function expectedScore(eloA, eloB) {
  return 1 / (1 + 10 ** ((eloB - eloA) / 400));
}

/**
 * Computes ELO deltas for 2 to 8 players.
 * - 1v1 uses standard K=32 Elo.
 * - Multi-player (3..8) uses pairwise normalized Elo so total swing remains bounded by K.
 *
 * @param {Array<{ id?: number, playerId?: number, elo?: number, rank?: number, finalRank?: number }>} rankedPlayers
 * @param {{ kFactor?: number }} [options]
 * @returns {Array<{ id: number, elo: number, rank: number, eloDelta: number, newElo: number }>}
 */
export function calculateEloDeltas(rankedPlayers, options = {}) {
  if (!Array.isArray(rankedPlayers) || rankedPlayers.length === 0) {
    return [];
  }

  const kFactor = options.kFactor ?? 32;
  const normalized = rankedPlayers.map((p, index) => {
    const id = p.id ?? p.playerId;
    const elo = Number.isFinite(p.elo) ? p.elo : 1000;
    const rank = p.rank ?? p.finalRank ?? index + 1;
    return { id, elo, rank };
  });

  const n = normalized.length;
  if (n === 1) {
    const p = normalized[0];
    return [{ id: p.id, elo: p.elo, rank: p.rank, eloDelta: 0, newElo: p.elo }];
  }

  const scale = kFactor / (n - 1);

  return normalized.map((playerA, i) => {
    let sumDiff = 0;
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      const playerB = normalized[j];
      const expected = expectedScore(playerA.elo, playerB.elo);
      let actual = 0.5;
      if (playerA.rank < playerB.rank) {
        actual = 1;
      } else if (playerA.rank > playerB.rank) {
        actual = 0;
      }
      sumDiff += actual - expected;
    }

    const eloDelta = Math.round(scale * sumDiff);
    const newElo = Math.max(100, playerA.elo + eloDelta);
    return {
      id: playerA.id,
      elo: playerA.elo,
      rank: playerA.rank,
      eloDelta,
      newElo,
    };
  });
}
