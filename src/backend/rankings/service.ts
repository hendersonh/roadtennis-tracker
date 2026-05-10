import { z } from "zod";
import prisma from "@/backend/db";
import { calculateEloShifts } from "./elo";

// Input validation schema using Zod
export const MatchResultSchema = z.object({
  matchId: z.string().cuid(),
  status: z.enum(["COMPLETED", "WALKOVER"]),
  player1Score: z.number().int().nonnegative().nullable().optional(),
  player2Score: z.number().int().nonnegative().nullable().optional(),
  winnerId: z.string().cuid(),
});

export type MatchResultInput = z.infer<typeof MatchResultSchema>;

/**
 * Service to validate match outcomes and process rankings atomically inside a database transaction.
 * Complies with ADR-001 and local database/security rules.
 */
export async function processMatchResult(input: MatchResultInput) {
  // 1. Validate payload structure
  const validated = MatchResultSchema.parse(input);

  // 2. Execute within a Prisma Transaction to ensure absolute atomic integrity
  return prisma.$transaction(async (tx) => {
    // Fetch match with 100% index coverage (No-Scan Policy compliant lookup by primary key)
    const match = await tx.match.findUnique({
      where: { id: validated.matchId },
      include: {
        player1: true,
        player2: true,
      },
    });

    if (!match) {
      throw new Error(`Match with ID "${validated.matchId}" not found.`);
    }

    if (match.status === "COMPLETED" || match.status === "WALKOVER") {
      throw new Error(`Match "${validated.matchId}" is already finalized.`);
    }

    const { player1, player2 } = match;
    if (!player1 || !player2) {
      throw new Error("Both players must be assigned to the match before finalizing.");
    }

    if (validated.winnerId !== player1.id && validated.winnerId !== player2.id) {
      throw new Error("The winnerId must match one of the assigned players.");
    }

    let p1EloShift = 0;
    let p2EloShift = 0;
    let p1Score = validated.player1Score ?? null;
    let p2Score = validated.player2Score ?? null;

    if (validated.status === "COMPLETED") {
      // Completed matches require explicit non-null scores
      if (p1Score === null || p1Score === undefined || p2Score === null || p2Score === undefined) {
        throw new Error("On-court completed matches require both player scores.");
      }

      // Enforce Barbados Road Tennis scoring rules:
      // A standard set is played to 21 points. A player must win by a margin of 2 points.
      const maxScore = Math.max(p1Score, p2Score);
      const minScore = Math.min(p1Score, p2Score);
      
      if (maxScore < 21) {
        throw new Error(`Invalid score: Winner must reach at least 21 points.`);
      }
      if (maxScore === 21 && (maxScore - minScore < 2)) {
        throw new Error(`Invalid score: Winner must win by at least 2 points (e.g. 21-19).`);
      }
      if (maxScore > 21 && (maxScore - minScore !== 2)) {
        throw new Error(`Invalid score deuce rule: Overtime sets must end with exactly a 2-point lead (e.g. 22-20, 23-21).`);
      }

      // Ensure the declared winner actually has the higher score
      if (validated.winnerId === player1.id && p1Score < p2Score) {
        throw new Error("Declared winnerId (Player 1) does not match the actual score leader.");
      }
      if (validated.winnerId === player2.id && p2Score < p1Score) {
        throw new Error("Declared winnerId (Player 2) does not match the actual score leader.");
      }

      // Calculate ELO Shifts based on total pre-match experience
      const p1TotalMatches = player1.wins + player1.losses + player1.walkovers;
      const p2TotalMatches = player2.wins + player2.losses + player2.walkovers;

      const outcome = validated.winnerId === player1.id ? 1 : 0;
      const shifts = calculateEloShifts(
        { rating: player1.eloRating, totalMatches: p1TotalMatches },
        { rating: player2.eloRating, totalMatches: p2TotalMatches },
        outcome
      );

      p1EloShift = shifts.shift1;
      p2EloShift = shifts.shift2;

      // Update Players under COMPLETED rules
      await tx.player.update({
        where: { id: player1.id },
        data: {
          eloRating: player1.eloRating + p1EloShift,
          wins: validated.winnerId === player1.id ? player1.wins + 1 : player1.wins,
          losses: validated.winnerId === player2.id ? player1.losses + 1 : player1.losses,
        },
      });

      await tx.player.update({
        where: { id: player2.id },
        data: {
          eloRating: player2.eloRating + p2EloShift,
          wins: validated.winnerId === player2.id ? player2.wins + 1 : player2.wins,
          losses: validated.winnerId === player1.id ? player2.losses + 1 : player2.losses,
        },
      });

    } else {
      // WALKOVER protection: ELO changes are exactly 0
      p1Score = null;
      p2Score = null;

      // Update Players under WALKOVER rules
      if (validated.winnerId === player1.id) {
        // Player 1 wins, Player 2 conceded
        await tx.player.update({
          where: { id: player1.id },
          data: { wins: player1.wins + 1 },
        });

        await tx.player.update({
          where: { id: player2.id },
          data: { 
            losses: player2.losses + 1,
            walkovers: player2.walkovers + 1, // Concession count incremented
          },
        });
      } else {
        // Player 2 wins, Player 1 conceded
        await tx.player.update({
          where: { id: player1.id },
          data: { 
            losses: player1.losses + 1,
            walkovers: player1.walkovers + 1, // Concession count incremented
          },
        });

        await tx.player.update({
          where: { id: player2.id },
          data: { wins: player2.wins + 1 },
        });
      }
    }

    // Update Match status and scores
    const updatedMatch = await tx.match.update({
      where: { id: validated.matchId },
      data: {
        status: validated.status,
        player1Score: p1Score,
        player2Score: p2Score,
        winnerId: validated.winnerId,
        walkover: validated.status === "WALKOVER",
      },
      include: {
        player1: true,
        player2: true,
      },
    });

    // Promote winner to parent bracket node match if applicable
    const bracketNode = await tx.bracketNode.findUnique({
      where: { matchId: validated.matchId },
    });

    if (bracketNode && bracketNode.parentId) {
      const parentNode = await tx.bracketNode.findUnique({
        where: { id: bracketNode.parentId },
      });

      if (parentNode && parentNode.matchId) {
        const isEvenChild = bracketNode.position % 2 === 0;
        await tx.match.update({
          where: { id: parentNode.matchId },
          data: isEvenChild 
            ? { player1Id: validated.winnerId } 
            : { player2Id: validated.winnerId },
        });
      }
    }

    return {
      match: updatedMatch,
      p1EloShift,
      p2EloShift,
    };
  });
}
