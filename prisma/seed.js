/* eslint-disable @typescript-eslint/no-require-imports */
const { PrismaClient } = require("../src/generated/prisma");
const prisma = new PrismaClient();

async function main() {
  console.log("Cleaning database...");
  await prisma.bracketNode.deleteMany();
  await prisma.match.deleteMany();
  await prisma.player.deleteMany();

  console.log("Seeding players...");
  const p1 = await prisma.player.create({
    data: {
      name: "Mark 'Bull' Williams",
      eloRating: 2180,
      wins: 45,
      losses: 3,
      walkovers: 0,
    }
  });

  const p2 = await prisma.player.create({
    data: {
      name: "Antoine 'Suga' Daniel",
      eloRating: 2125,
      wins: 40,
      losses: 5,
      walkovers: 1,
    }
  });

  const p3 = await prisma.player.create({
    data: {
      name: "Dario 'Slayer' Carter",
      eloRating: 2045,
      wins: 32,
      losses: 8,
      walkovers: 0,
    }
  });

  const p4 = await prisma.player.create({
    data: {
      name: "Kim 'Flash' Holder",
      eloRating: 1980,
      wins: 28,
      losses: 10,
      walkovers: 0,
    }
  });

  const p5 = await prisma.player.create({
    data: {
      name: "Sherwin 'Tiger' Cox",
      eloRating: 1895,
      wins: 24,
      losses: 12,
      walkovers: 2,
    }
  });

  console.log("Seeding matches...");
  await prisma.match.create({
    data: {
      round: 1,
      status: "COMPLETED",
      player1Id: p1.id,
      player2Id: p4.id,
      player1Score: 21,
      player2Score: 15,
      winnerId: p1.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 1,
      status: "COMPLETED",
      player1Id: p5.id,
      player2Id: p2.id,
      player1Score: 9,
      player2Score: 21,
      winnerId: p2.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 2,
      status: "LIVE",
      player1Id: p1.id,
      player2Id: p2.id,
      player1Score: 18,
      player2Score: 17,
    }
  });

  await prisma.match.create({
    data: {
      round: 1,
      status: "WALKOVER",
      player1Id: p3.id,
      player2Id: p5.id,
      walkover: true,
      winnerId: p3.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 1,
      status: "SCHEDULED",
      player1Id: p3.id,
      player2Id: p4.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 2,
      status: "SCHEDULED",
      player1Id: p3.id,
      player2Id: p5.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 3,
      status: "SCHEDULED",
      player1Id: p1.id,
      player2Id: p3.id,
    }
  });

  await prisma.match.create({
    data: {
      round: 3,
      status: "SCHEDULED",
      player1Id: p2.id,
      player2Id: p5.id,
    }
  });

  console.log("Database successfully seeded!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
