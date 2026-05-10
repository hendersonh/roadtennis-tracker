import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { execSync } from "child_process";
import prisma from "@/backend/db";
import { getKFactor, getExpectedScore, calculateEloShifts } from "@/backend/rankings/elo";
import { processMatchResult } from "@/backend/rankings/service";

describe("Mathematical ELO Ranking Engine - Unit Tests", () => {
  it("resolves dynamic K-Factors correctly based on athlete profile", () => {
    // 1. Provisional Player (total matches < 10): K = 40
    expect(getKFactor(1500, 5)).toBe(40);
    expect(getKFactor(2200, 9)).toBe(40); // Experience overrides master rating limit

    // 2. High-Rated Master (total matches >= 10, rating > 2000): K = 16
    expect(getKFactor(2050, 15)).toBe(16);

    // 3. Standard Active Player: K = 32
    expect(getKFactor(1500, 15)).toBe(32);
    expect(getKFactor(1999, 10)).toBe(32);
  });

  it("calculates correct expected match probabilities", () => {
    // Identical ratings must return 50/50 probability (0.5 expected score)
    expect(getExpectedScore(1500, 1500)).toBe(0.5);

    // Significantly stronger player should have a higher expectation
    const expectedStronger = getExpectedScore(2000, 1600);
    expect(expectedStronger).toBeGreaterThan(0.9);

    // Weaker player should have a lower expectation
    const expectedWeaker = getExpectedScore(1600, 2000);
    expect(expectedWeaker).toBeLessThan(0.1);

    // Complementarity check: expectations must sum to 1.0
    expect(expectedStronger + expectedWeaker).toBeCloseTo(1.0, 5);
  });

  it("calculates precise balanced ELO rating shifts", () => {
    const p1 = { rating: 1500, totalMatches: 12 }; // Standard active player (K=32)
    const p2 = { rating: 1500, totalMatches: 12 }; // Standard active player (K=32)

    // Player 1 wins
    const shifts = calculateEloShifts(p1, p2, 1);
    expect(shifts.shift1).toBe(16); // 32 * (1 - 0.5) = 16
    expect(shifts.shift2).toBe(-16); // 32 * (0 - 0.5) = -16
  });
});

describe("Ranking Service & Transaction Integration Tests", () => {
  // Setup isolated SQLite test database schema
  beforeAll(() => {
    console.log("TEST RUNNING WITH DATABASE_URL:", process.env.DATABASE_URL);
    execSync("npx prisma db push --accept-data-loss --force-reset", {
      env: { ...process.env },
    });
  });

  // Wipe all records before every test to guarantee 100% test case isolation
  beforeEach(async () => {
    await prisma.match.deleteMany({});
    await prisma.player.deleteMany({});
  });

  it("processes standard completed match result and updates ELO and player stats", async () => {
    // Seed two standard active players (with >10 matches to use standard K=32)
    const player1 = await prisma.player.create({
      data: { name: "Mark Williams", eloRating: 1500, wins: 8, losses: 4, walkovers: 0 },
    });
    const player2 = await prisma.player.create({
      data: { name: "Antoine Daniel", eloRating: 1500, wins: 6, losses: 6, walkovers: 0 },
    });

    // Seed scheduled match
    const match = await prisma.match.create({
      data: { round: 1, status: "SCHEDULED", player1Id: player1.id, player2Id: player2.id },
    });

    // Finalize standard completed match with 21-19 scores (Winner: Player 1)
    const result = await processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 19,
      winnerId: player1.id,
    });

    expect(result.p1EloShift).toBe(16);
    expect(result.p2EloShift).toBe(-16);

    // Verify Match status and final fields
    expect(result.match.status).toBe("COMPLETED");
    expect(result.match.player1Score).toBe(21);
    expect(result.match.player2Score).toBe(19);
    expect(result.match.winnerId).toBe(player1.id);
    expect(result.match.walkover).toBe(false);

    // Verify updated Player statistics in database
    const updatedP1 = await prisma.player.findUnique({ where: { id: player1.id } });
    const updatedP2 = await prisma.player.findUnique({ where: { id: player2.id } });

    expect(updatedP1?.eloRating).toBe(1516);
    expect(updatedP1?.wins).toBe(9);
    expect(updatedP1?.losses).toBe(4);

    expect(updatedP2?.eloRating).toBe(1484);
    expect(updatedP2?.wins).toBe(6);
    expect(updatedP2?.losses).toBe(7);
  });

  it("applies walkover protection correctly (wins/losses update, ELO remains unchanged)", async () => {
    const player1 = await prisma.player.create({
      data: { name: "Dario Carter", eloRating: 1600, wins: 15, losses: 2, walkovers: 0 },
    });
    const player2 = await prisma.player.create({
      data: { name: "Kim Holder", eloRating: 1600, wins: 12, losses: 5, walkovers: 1 },
    });

    const match = await prisma.match.create({
      data: { round: 2, status: "SCHEDULED", player1Id: player1.id, player2Id: player2.id },
    });

    // Finalize as Walkover (Player 1 wins, Player 2 forfeits)
    const result = await processMatchResult({
      matchId: match.id,
      status: "WALKOVER",
      winnerId: player1.id,
    });

    // ELO shifts must be precisely 0 under walkover protection rule (ADR-001)
    expect(result.p1EloShift).toBe(0);
    expect(result.p2EloShift).toBe(0);

    expect(result.match.status).toBe("WALKOVER");
    expect(result.match.walkover).toBe(true);
    expect(result.match.player1Score).toBeNull();
    expect(result.match.player2Score).toBeNull();

    // Verify DB states
    const updatedP1 = await prisma.player.findUnique({ where: { id: player1.id } });
    const updatedP2 = await prisma.player.findUnique({ where: { id: player2.id } });

    expect(updatedP1?.eloRating).toBe(1600); // Rating protected
    expect(updatedP1?.wins).toBe(16); // Normal win registered

    expect(updatedP2?.eloRating).toBe(1600); // Rating protected
    expect(updatedP2?.losses).toBe(6); // Loss registered
    expect(updatedP2?.walkovers).toBe(2); // Walkover concession tally incremented
  });

  it("calculates ELO shifts using K=40 for provisional players with fewer than 10 matches", async () => {
    const provisional = await prisma.player.create({
      data: { name: "Newbie", eloRating: 1500, wins: 2, losses: 2, walkovers: 0 }, // 4 total matches pre-game (K=40)
    });
    const standard = await prisma.player.create({
      data: { name: "Vet", eloRating: 1500, wins: 12, losses: 8, walkovers: 0 }, // 20 total matches pre-game (K=32)
    });

    const match = await prisma.match.create({
      data: { round: 1, status: "SCHEDULED", player1Id: provisional.id, player2Id: standard.id },
    });

    const result = await processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 10,
      winnerId: provisional.id,
    });

    // Provisional player gains with K=40: 40 * (1 - 0.5) = 20
    expect(result.p1EloShift).toBe(20);
    // Standard player loses with K=32: 32 * (0 - 0.5) = -16
    expect(result.p2EloShift).toBe(-16);
  });

  it("calculates ELO shifts using K=16 for high-rated masters (>2000 ELO)", async () => {
    const master = await prisma.player.create({
      data: { name: "Mark Williams", eloRating: 2100, wins: 15, losses: 0, walkovers: 0 }, // ELO > 2000, >10 matches (K=16)
    });
    const standard = await prisma.player.create({
      data: { name: "Challenger", eloRating: 1500, wins: 12, losses: 8, walkovers: 0 }, // (K=32)
    });

    const match = await prisma.match.create({
      data: { round: 1, status: "SCHEDULED", player1Id: master.id, player2Id: standard.id },
    });

    const result = await processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 19,
      winnerId: master.id,
    });

    // Master should have very low shift since standard ELO probability expected them to win
    expect(result.p1EloShift).toBeLessThan(5);
    expect(result.p1EloShift).toBeGreaterThan(0);
  });

  it("throws validation error for invalid scores (must reach 21, must win by 2, etc.)", async () => {
    const player1 = await prisma.player.create({
      data: { name: "Player 1", eloRating: 1500 },
    });
    const player2 = await prisma.player.create({
      data: { name: "Player 2", eloRating: 1500 },
    });
    const match = await prisma.match.create({
      data: { round: 1, player1Id: player1.id, player2Id: player2.id },
    });

    // 1. Below 21 points
    await expect(processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 19,
      player2Score: 17,
      winnerId: player1.id,
    })).rejects.toThrow(/Winner must reach at least 21 points/);

    // 2. Margin less than 2
    await expect(processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 20,
      winnerId: player1.id,
    })).rejects.toThrow(/Winner must win by at least 2 points/);

    // 3. Overtime margin not exactly 2 (deuce rule violation)
    await expect(processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 24,
      player2Score: 21,
      winnerId: player1.id,
    })).rejects.toThrow(/Overtime sets must end with exactly a 2-point lead/);

    // 4. Declared winnerId does not match score leader
    await expect(processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 15,
      winnerId: player2.id, // Player 2 declared winner despite lower score
    })).rejects.toThrow(/does not match the actual score leader/);
  });

  it("throws error when duplicate finalizing a finalized match", async () => {
    const player1 = await prisma.player.create({ data: { name: "P1" } });
    const player2 = await prisma.player.create({ data: { name: "P2" } });
    const match = await prisma.match.create({
      data: { round: 1, status: "COMPLETED", player1Id: player1.id, player2Id: player2.id },
    });

    await expect(processMatchResult({
      matchId: match.id,
      status: "COMPLETED",
      player1Score: 21,
      player2Score: 19,
      winnerId: player1.id,
    })).rejects.toThrow(/is already finalized/);
  });
});
