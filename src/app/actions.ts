"use server";

import prisma from "@/backend/db";
import { processMatchResult } from "@/backend/rankings/service";
import { revalidatePath } from "next/cache";

export async function getPlayers() {
  return prisma.player.findMany({
    select: {
      id: true,
      name: true,
      alias: true,
      gender: true,
      age: true,
      eloRating: true,
      wins: true,
      losses: true,
      walkovers: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [
      { eloRating: "desc" },
      { wins: "desc" },
    ],
  });
}

export async function getMatches() {
  return prisma.match.findMany({
    include: {
      player1: {
        select: {
          id: true,
          name: true,
          eloRating: true,
          wins: true,
          losses: true,
          walkovers: true,
        },
      },
      player2: {
        select: {
          id: true,
          name: true,
          eloRating: true,
          wins: true,
          losses: true,
          walkovers: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function registerPlayer(
  name: string,
  extra?: {
    alias?: string | null;
    gender?: string | null;
    age?: number | null;
    email?: string | null;
    phone?: string | null;
  }
) {
  if (!name.trim()) throw new Error("Player name cannot be empty.");

  const player = await prisma.player.create({
    data: {
      name: name.trim(),
      alias: extra?.alias?.trim() || null,
      gender: extra?.gender?.trim() || null,
      age: extra?.age || null,
      email: extra?.email?.trim() || null,
      phone: extra?.phone?.trim() || null,
      eloRating: 1500.0,
      wins: 0,
      losses: 0,
      walkovers: 0,
    },
    select: {
      id: true,
      name: true,
      alias: true,
      gender: true,
      age: true,
      eloRating: true,
      wins: true,
      losses: true,
      walkovers: true,
    },
  });

  revalidatePath("/");
  return player;
}

export async function finalizeMatch(input: {
  matchId: string;
  status: "COMPLETED" | "WALKOVER";
  player1Score?: number | null;
  player2Score?: number | null;
  winnerId: string;
}) {
  const result = await processMatchResult({
    matchId: input.matchId,
    status: input.status,
    player1Score: input.player1Score ?? undefined,
    player2Score: input.player2Score ?? undefined,
    winnerId: input.winnerId,
  });

  revalidatePath("/");
  return result;
}

export async function resetTournament() {
  await prisma.$transaction(async (tx) => {
    const nodes = await tx.bracketNode.findMany({
      select: { matchId: true },
    });
    const matchIds = nodes.map((n) => n.matchId).filter((id): id is string => !!id);

    // Wipe bracket nodes first
    await tx.bracketNode.deleteMany({});

    // Wipe associated matches
    if (matchIds.length > 0) {
      await tx.match.deleteMany({
        where: { id: { in: matchIds } },
      });
    }
  });

  revalidatePath("/");
}

export async function generateTournament(playerIds: string[]) {
  if (!playerIds || playerIds.length < 2) {
    throw new Error("A tournament requires at least 2 players.");
  }

  // Clear any existing active tournament bracket
  await resetTournament();

  await prisma.$transaction(async (tx) => {
    // 1. Sort selected players by ELO descending to establish seeds
    const players = await tx.player.findMany({
      where: { id: { in: playerIds } },
      orderBy: { eloRating: "desc" },
    });

    const N = players.length;
    let M = 2;
    while (M < N) {
      M *= 2;
    }

    const totalRounds = Math.log2(M);

    // 2. Generate standard single-elimination bracket seeding order of size M
    let seedingOrder = [1];
    while (seedingOrder.length < M) {
      const nextOrder: number[] = [];
      const target = seedingOrder.length * 2 + 1;
      for (const seed of seedingOrder) {
        nextOrder.push(seed);
        nextOrder.push(target - seed);
      }
      seedingOrder = nextOrder;
    }

    // 3. Build BracketNodes and Matches from Final (totalRounds) down to Round 1
    const createdNodes = new Map<string, { id: string; matchId: string }>();

    for (let r = totalRounds; r >= 1; r--) {
      const numMatchesInRound = Math.pow(2, totalRounds - r);

      for (let p = 0; p < numMatchesInRound; p++) {
        // Create scheduled Match for this node
        const match = await tx.match.create({
          data: {
            round: r,
            status: "SCHEDULED",
          },
        });

        // Resolve parent node link if not the Final round
        let parentId: string | undefined = undefined;
        if (r < totalRounds) {
          const parentPosition = Math.floor(p / 2);
          const parentKey = `${r + 1}:${parentPosition}`;
          const parentNode = createdNodes.get(parentKey);
          if (parentNode) {
            parentId = parentNode.id;
          }
        }

        // Create the BracketNode record
        const node = await tx.bracketNode.create({
          data: {
            round: r,
            position: p,
            matchId: match.id,
            parentId,
          },
        });

        createdNodes.set(`${r}:${p}`, { id: node.id, matchId: match.id });
      }
    }

    // 4. Seed Round 1 matches and auto-complete matches with Byes
    const round1NodesCount = M / 2;
    for (let p = 0; p < round1NodesCount; p++) {
      const nodeKey = `1:${p}`;
      const nodeInfo = createdNodes.get(nodeKey);
      if (!nodeInfo) continue;

      const p1Seed = seedingOrder[p * 2];
      const p2Seed = seedingOrder[p * 2 + 1];

      const p1 = p1Seed <= N ? players[p1Seed - 1] : null;
      const p2 = p2Seed <= N ? players[p2Seed - 1] : null;

      if (!p1 && !p2) continue;

      if (p1 && p2) {
        // Both players exist: standard Round 1 match setup
        await tx.match.update({
          where: { id: nodeInfo.matchId },
          data: {
            player1Id: p1.id,
            player2Id: p2.id,
          },
        });
      } else {
        // One player receives a Bye (the other seed > N)
        const winner = p1 || p2;
        if (winner) {
          await tx.match.update({
            where: { id: nodeInfo.matchId },
            data: {
              player1Id: p1 ? p1.id : null,
              player2Id: p2 ? p2.id : null,
              status: "COMPLETED",
              winnerId: winner.id,
              player1Score: p1 ? 21 : null,
              player2Score: p2 ? 21 : null,
            },
          });

          // Promote the winner immediately to the parent match slot
          const node = await tx.bracketNode.findUnique({
            where: { id: nodeInfo.id },
          });
          if (node && node.parentId) {
            const parentNode = await tx.bracketNode.findUnique({
              where: { id: node.parentId },
            });
            if (parentNode && parentNode.matchId) {
              const isEvenChild = node.position % 2 === 0;
              await tx.match.update({
                where: { id: parentNode.matchId },
                data: isEvenChild
                  ? { player1Id: winner.id }
                  : { player2Id: winner.id },
              });
            }
          }
        }
      }
    }
  });

  revalidatePath("/");
}

export async function getBracket() {
  return prisma.bracketNode.findMany({
    include: {
      match: {
        include: {
          player1: {
            select: {
              id: true,
              name: true,
              eloRating: true,
              wins: true,
              losses: true,
              walkovers: true,
            },
          },
          player2: {
            select: {
              id: true,
              name: true,
              eloRating: true,
              wins: true,
              losses: true,
              walkovers: true,
            },
          },
          winner: {
            select: {
              id: true,
              name: true,
              eloRating: true,
            },
          },
        },
      },
    },
    orderBy: [
      { round: "asc" },
      { position: "asc" },
    ],
  });
}
