/**
 * Pure Mathematical ELO Ranking Engine
 * Under ADR-001 (Global Ranking & Walkover Protection Logic)
 * Contains zero external or database dependencies for flawless unit-testability.
 */

/**
 * Calculates the dynamic K-Factor based on player experience and rating.
 * 
 * Rules:
 * 1. Provisional Players (total matches < 10): K = 40
 * 2. High-Rated Masters (ELO > 2000): K = 16
 * 3. Standard Players: K = 32
 */
export function getKFactor(rating: number, totalMatches: number): number {
  if (totalMatches < 10) {
    return 40;
  }
  if (rating > 2000) {
    return 16;
  }
  return 32;
}

/**
 * Calculates the expected score of Player A against Player B.
 * 
 * Formula: 1 / (1 + 10^((ratingB - ratingA) / 400))
 */
export function getExpectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

interface PlayerStats {
  rating: number;
  totalMatches: number;
}

interface EloShifts {
  shift1: number;
  shift2: number;
}

/**
 * Calculates rating shifts for both players based on the match outcome.
 * 
 * @param player1 Player 1 stats (rating and total matches played BEFORE the match)
 * @param player2 Player 2 stats (rating and total matches played BEFORE the match)
 * @param outcome Outcome for Player 1: 1 = Win, 0 = Loss, 0.5 = Draw
 * @returns Rating change shifts for both players (positive or negative)
 */
export function calculateEloShifts(
  player1: PlayerStats,
  player2: PlayerStats,
  outcome: 1 | 0 | 0.5
): EloShifts {
  const expected1 = getExpectedScore(player1.rating, player2.rating);
  const expected2 = getExpectedScore(player2.rating, player1.rating);

  const k1 = getKFactor(player1.rating, player1.totalMatches);
  const k2 = getKFactor(player2.rating, player2.totalMatches);

  const actual1 = outcome;
  const actual2 = (1 - outcome) as 1 | 0 | 0.5;

  const shift1 = k1 * (actual1 - expected1);
  const shift2 = k2 * (actual2 - expected2);

  // Round shifts to 2 decimal places to prevent floating-point representation drift
  return {
    shift1: Math.round(shift1 * 100) / 100,
    shift2: Math.round(shift2 * 100) / 100,
  };
}
