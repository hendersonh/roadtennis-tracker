import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { execSync } from "child_process";
import prisma from "@/backend/db";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  generateTournament,
  resetTournament,
  finalizeMatch,
  getBracket,
} from "@/app/actions";

describe("Tournament Bracket Integration & Math Tests", () => {
  // 1. Setup isolated SQLite test database schema
  beforeAll(() => {
    console.log("TEST RUNNING WITH DATABASE_URL:", process.env.DATABASE_URL);
    execSync("npx prisma db push --accept-data-loss --force-reset", {
      env: { ...process.env },
    });
  });

  // 2. Wipe all records before every test to guarantee 100% test isolation
  beforeEach(async () => {
    await prisma.bracketNode.deleteMany({});
    await prisma.match.deleteMany({});
    await prisma.player.deleteMany({});
  });

  // Helper to create N players with descending ELO ratings
  async function createTestPlayers(count: number) {
    const players = [];
    for (let i = 1; i <= count; i++) {
      const p = await prisma.player.create({
        data: {
          name: `Player Seed ${i}`,
          eloRating: 1500 - i * 10, // Deterministic descending order
          wins: 0,
          losses: 0,
          walkovers: 0,
        },
      });
      players.push(p);
    }
    return players;
  }

  describe("Tournament Generation & Seeding Layouts", () => {
    it("throws a validation error when trying to generate a bracket with fewer than 2 players", async () => {
      await expect(generateTournament([])).rejects.toThrow(
        "A tournament requires at least 2 players."
      );

      const players = await createTestPlayers(1);
      await expect(generateTournament([players[0].id])).rejects.toThrow(
        "A tournament requires at least 2 players."
      );
    });

    it("correctly seeds a perfect 4-player tournament with no byes", async () => {
      const players = await createTestPlayers(4);
      const playerIds = players.map((p) => p.id);

      await generateTournament(playerIds);

      const nodes = await getBracket();
      expect(nodes.length).toBe(3); // 2 in Round 1, 1 in Round 2

      // Verify Round 1 matches
      const round1 = nodes.filter((n) => n.round === 1);
      expect(round1.length).toBe(2);

      // Seed order: [1, 4, 2, 3]
      // Match 1 (position 0): Seed 1 vs Seed 4
      const m0 = round1.find((n) => n.position === 0)?.match;
      expect(m0?.player1Id).toBe(players[0].id); // Seed 1
      expect(m0?.player2Id).toBe(players[3].id); // Seed 4
      expect(m0?.status).toBe("SCHEDULED");

      // Match 2 (position 1): Seed 2 vs Seed 3
      const m1 = round1.find((n) => n.position === 1)?.match;
      expect(m1?.player1Id).toBe(players[1].id); // Seed 2
      expect(m1?.player2Id).toBe(players[2].id); // Seed 3
      expect(m1?.status).toBe("SCHEDULED");

      // Verify Round 2 match (the final is empty initially)
      const round2 = nodes.filter((n) => n.round === 2);
      expect(round2.length).toBe(1);
      expect(round2[0].match?.player1Id).toBeNull();
      expect(round2[0].match?.player2Id).toBeNull();
      expect(round2[0].match?.status).toBe("SCHEDULED");
    });

    it("correctly seeds an 8-player tournament with no byes", async () => {
      const players = await createTestPlayers(8);
      await generateTournament(players.map((p) => p.id));

      const nodes = await getBracket();
      expect(nodes.length).toBe(7); // 4 in R1, 2 in R2, 1 in R3

      const r1 = nodes.filter((n) => n.round === 1);
      expect(r1.length).toBe(4);

      // Seeding order for M=8: [1, 8, 4, 5, 2, 7, 3, 6]
      // Match 0: Seed 1 vs Seed 8
      const m0 = r1.find((n) => n.position === 0)?.match;
      expect(m0?.player1Id).toBe(players[0].id);
      expect(m0?.player2Id).toBe(players[7].id);

      // Match 1: Seed 4 vs Seed 5
      const m1 = r1.find((n) => n.position === 1)?.match;
      expect(m1?.player1Id).toBe(players[3].id);
      expect(m1?.player2Id).toBe(players[4].id);

      // Match 2: Seed 2 vs Seed 7
      const m2 = r1.find((n) => n.position === 2)?.match;
      expect(m2?.player1Id).toBe(players[1].id);
      expect(m2?.player2Id).toBe(players[6].id);

      // Match 3: Seed 3 vs Seed 6
      const m3 = r1.find((n) => n.position === 3)?.match;
      expect(m3?.player1Id).toBe(players[2].id);
      expect(m3?.player2Id).toBe(players[5].id);
    });
  });

  describe("Bye Allocation & Instant Promotion", () => {
    it("assigns a bye to Seed 1 in a 3-player tournament and auto-promotes them to the final", async () => {
      const players = await createTestPlayers(3); // Seeds 1, 2, 3
      await generateTournament(players.map((p) => p.id));

      const nodes = await getBracket();
      // Total size M=4, so 3 nodes total
      expect(nodes.length).toBe(3);

      const r1 = nodes.filter((n) => n.round === 1);
      const r2 = nodes.filter((n) => n.round === 2);

      // Match 0: Seed 1 (exists) vs Seed 4 (no player) -> BYE!
      const m0 = r1.find((n) => n.position === 0)?.match;
      expect(m0?.player1Id).toBe(players[0].id);
      expect(m0?.player2Id).toBeNull();
      expect(m0?.status).toBe("COMPLETED");
      expect(m0?.winnerId).toBe(players[0].id);
      expect(m0?.player1Score).toBe(21);
      expect(m0?.player2Score).toBeNull();

      // Match 1: Seed 2 vs Seed 3 -> Standard SCHEDULED match
      const m1 = r1.find((n) => n.position === 1)?.match;
      expect(m1?.player1Id).toBe(players[1].id);
      expect(m1?.player2Id).toBe(players[2].id);
      expect(m1?.status).toBe("SCHEDULED");

      // Verify immediate promotion to Final (Round 2)
      // Since Node 1:0 is even, Player 1 is promoted to the player1Id slot of Node 2:0
      expect(r2[0].match?.player1Id).toBe(players[0].id);
      expect(r2[0].match?.player2Id).toBeNull(); // Waiting for Seed 2 vs Seed 3
      expect(r2[0].match?.status).toBe("SCHEDULED");
    });

    it("handles 5-player bye allocations and promotions in an 8-bracket layout", async () => {
      const players = await createTestPlayers(5); // Seeds 1, 2, 3, 4, 5
      await generateTournament(players.map((p) => p.id));

      const nodes = await getBracket();
      expect(nodes.length).toBe(7); // Size M=8, so 7 nodes

      const r1 = nodes.filter((n) => n.round === 1);
      const r2 = nodes.filter((n) => n.round === 2);

      // Seeding matchups:
      // Position 0: Seed 1 (exist) vs Seed 8 (null) -> BYE
      const m0 = r1.find((n) => n.position === 0)?.match;
      expect(m0?.player1Id).toBe(players[0].id);
      expect(m0?.player2Id).toBeNull();
      expect(m0?.status).toBe("COMPLETED");

      // Position 1: Seed 4 (exist) vs Seed 5 (exist) -> SCHEDULED
      const m1 = r1.find((n) => n.position === 1)?.match;
      expect(m1?.player1Id).toBe(players[3].id);
      expect(m1?.player2Id).toBe(players[4].id);
      expect(m1?.status).toBe("SCHEDULED");

      // Position 2: Seed 2 (exist) vs Seed 7 (null) -> BYE
      const m2 = r1.find((n) => n.position === 2)?.match;
      expect(m2?.player1Id).toBe(players[1].id);
      expect(m2?.player2Id).toBeNull();
      expect(m2?.status).toBe("COMPLETED");

      // Position 3: Seed 3 (exist) vs Seed 6 (null) -> BYE
      const m3 = r1.find((n) => n.position === 3)?.match;
      expect(m3?.player1Id).toBe(players[2].id);
      expect(m3?.player2Id).toBeNull();
      expect(m3?.status).toBe("COMPLETED");

      // Verify Round 2 (Quarterfinals / Semifinals depending on depth) promotions
      // Round 2 position 0 is parent of Round 1 pos 0 & 1
      const r2Node0 = r2.find((n) => n.position === 0)?.match;
      expect(r2Node0?.player1Id).toBe(players[0].id); // Promoted Seed 1
      expect(r2Node0?.player2Id).toBeNull(); // Waiting for Seed 4 vs Seed 5 winner

      // Round 2 position 1 is parent of Round 1 pos 2 & 3
      const r2Node1 = r2.find((n) => n.position === 1)?.match;
      expect(r2Node1?.player1Id).toBe(players[1].id); // Promoted Seed 2
      expect(r2Node1?.player2Id).toBe(players[2].id); // Promoted Seed 3
    });
  });

  describe("Winner Promotion & Manual Finalization", () => {
    it("promotes winners of active matches to parent matches correctly on score submission", async () => {
      const players = await createTestPlayers(4);
      await generateTournament(players.map((p) => p.id));

      const nodesBefore = await getBracket();
      const r1Match1 = nodesBefore.filter((n) => n.round === 1 && n.position === 0)[0].match;
      const r1Match2 = nodesBefore.filter((n) => n.round === 1 && n.position === 1)[0].match;

      expect(r1Match1).toBeDefined();
      expect(r1Match2).toBeDefined();

      // Finalize Match 1 (Seed 1 vs Seed 4) -> Seed 1 wins 21-15
      await finalizeMatch({
        matchId: r1Match1!.id,
        status: "COMPLETED",
        player1Score: 21,
        player2Score: 15,
        winnerId: players[0].id,
      });

      // Verify Match 1 winner promoted as player1Id of the final round match
      let nodesAfter = await getBracket();
      let finalMatch = nodesAfter.filter((n) => n.round === 2)[0].match;
      expect(finalMatch?.player1Id).toBe(players[0].id);
      expect(finalMatch?.player2Id).toBeNull();

      // Finalize Match 2 (Seed 2 vs Seed 3) -> Seed 3 wins 22-20
      await finalizeMatch({
        matchId: r1Match2!.id,
        status: "COMPLETED",
        player1Score: 20,
        player2Score: 22,
        winnerId: players[2].id, // Player Seed 3
      });

      // Verify Match 2 winner promoted as player2Id of the final round match
      nodesAfter = await getBracket();
      finalMatch = nodesAfter.filter((n) => n.round === 2)[0].match;
      expect(finalMatch?.player1Id).toBe(players[0].id);
      expect(finalMatch?.player2Id).toBe(players[2].id);
    });

    it("promotes winners correctly under walkover rules", async () => {
      const players = await createTestPlayers(4);
      await generateTournament(players.map((p) => p.id));

      const nodes = await getBracket();
      const r1Match1 = nodes.filter((n) => n.round === 1 && n.position === 0)[0].match;

      // Finalize Match 1 as a walkover win for Player 4 (forfeited by Player 1)
      await finalizeMatch({
        matchId: r1Match1!.id,
        status: "WALKOVER",
        winnerId: players[3].id, // Player Seed 4
      });

      // Verify walkover winner is promoted to parent final match
      const nodesAfter = await getBracket();
      const finalMatch = nodesAfter.filter((n) => n.round === 2)[0].match;
      expect(finalMatch?.player1Id).toBe(players[3].id);
    });
  });

  describe("Reset Cascades & Integrity", () => {
    it("safely clears all bracket nodes and matches on reset but keeps players and ratings intact", async () => {
      const players = await createTestPlayers(4);
      await generateTournament(players.map((p) => p.id));

      // Double-check nodes and matches are seeded
      let nodes = await prisma.bracketNode.findMany({});
      let matches = await prisma.match.findMany({});
      expect(nodes.length).toBe(3);
      expect(matches.length).toBe(3);

      // Perform reset
      await resetTournament();

      // Assert complete bracket wipe
      nodes = await prisma.bracketNode.findMany({});
      matches = await prisma.match.findMany({});
      expect(nodes.length).toBe(0);
      expect(matches.length).toBe(0);

      // Assert players are completely preserved
      const savedPlayers = await prisma.player.findMany({});
      expect(savedPlayers.length).toBe(4);
      expect(savedPlayers.find((p) => p.name === "Player Seed 1")?.eloRating).toBe(1490);
    });
  });
});
