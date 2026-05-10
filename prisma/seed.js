/* eslint-disable @typescript-eslint/no-require-imports */
const { PrismaClient } = require("../src/generated/prisma");
const prisma = new PrismaClient();

const REAL_PLAYERS = [
  {
    name: "Mark Griffith",
    alias: "Venom",
    gender: "Male",
    age: 36,
    email: "venom.griffith@gmail.com",
    phone: "+1 (246) 555-0101",
    eloRating: 2180,
    wins: 45,
    losses: 3,
    walkovers: 0,
  },
  {
    name: "Shakeem Nurse",
    alias: "The Nurse",
    gender: "Male",
    age: 24,
    email: "shakeem.nurse@yahoo.com",
    phone: "+1 (246) 555-0102",
    eloRating: 2150,
    wins: 42,
    losses: 4,
    walkovers: 0,
  },
  {
    name: "Antoine Daniel",
    alias: "Lil' Man",
    gender: "Male",
    age: 42,
    email: "lilman.daniel@gmail.com",
    phone: "+1 (246) 555-0104",
    eloRating: 2125,
    wins: 40,
    losses: 5,
    walkovers: 1,
  },
  {
    name: "Junior White",
    alias: "Michael Jackson",
    gender: "Male",
    age: 48,
    email: "mjackson.white@gmail.com",
    phone: "+1 (246) 555-0105",
    eloRating: 2100,
    wins: 50,
    losses: 8,
    walkovers: 0,
  },
  {
    name: "Dario Carter",
    alias: "Slayer",
    gender: "Male",
    age: 31,
    email: "slayer.carter@gmail.com",
    phone: "+1 (246) 555-0108",
    eloRating: 2045,
    wins: 32,
    losses: 8,
    walkovers: 0,
  },
  {
    name: "Kim Holder",
    alias: "Flash",
    gender: "Female",
    age: 34,
    email: "flash.holder@gmail.com",
    phone: "+1 (246) 555-0106",
    eloRating: 1980,
    wins: 28,
    losses: 10,
    walkovers: 0,
  },
  {
    name: "Sheldene Walrond",
    alias: "Empress",
    gender: "Female",
    age: 29,
    email: "sheldene.walrond@gmail.com",
    phone: "+1 (246) 555-0103",
    eloRating: 1950,
    wins: 30,
    losses: 11,
    walkovers: 1,
  },
  {
    name: "Sherwin Cox",
    alias: "Tiger",
    gender: "Male",
    age: 39,
    email: "tiger.cox@gmail.com",
    phone: "+1 (246) 555-0107",
    eloRating: 1895,
    wins: 24,
    losses: 12,
    walkovers: 2,
  },
  {
    name: "Emar Edwards",
    alias: "The Prodigy",
    gender: "Male",
    age: 22,
    email: "emar.edwards@gmail.com",
    phone: "+1 (246) 555-0109",
    eloRating: 1850,
    wins: 18,
    losses: 9,
    walkovers: 0,
  },
  {
    name: "Darius Gaskin",
    alias: "Bofic",
    gender: "Male",
    age: 33,
    email: "bofic.gaskin@gmail.com",
    phone: "+1 (246) 555-0111",
    eloRating: 1820,
    wins: 20,
    losses: 10,
    walkovers: 1,
  },
  {
    name: "Rachel Smith",
    alias: "Storm",
    gender: "Female",
    age: 27,
    email: "storm.smith@gmail.com",
    phone: "+1 (246) 555-0110",
    eloRating: 1780,
    wins: 15,
    losses: 9,
    walkovers: 0,
  },
  {
    name: "Maudlyn Ronald",
    alias: "Queen Bee",
    gender: "Female",
    age: 32,
    email: "queen.ronald@gmail.com",
    phone: "+1 (246) 555-0112",
    eloRating: 1750,
    wins: 14,
    losses: 10,
    walkovers: 0,
  },
  {
    name: "David Shurland",
    alias: "Davy",
    gender: "Male",
    age: 45,
    email: "davy.shurland@gmail.com",
    phone: "+1 (246) 555-0113",
    eloRating: 1720,
    wins: 16,
    losses: 14,
    walkovers: 2,
  },
  {
    name: "Sandra Edwards",
    alias: "Cyclone",
    gender: "Female",
    age: 35,
    email: "cyclone.edwards@gmail.com",
    phone: "+1 (246) 555-0114",
    eloRating: 1690,
    wins: 12,
    losses: 12,
    walkovers: 0,
  },
  {
    name: "Dave Cumberbatch",
    alias: "The Wave",
    gender: "Male",
    age: 38,
    email: "wave.cumberbatch@gmail.com",
    phone: "+1 (246) 555-0115",
    eloRating: 1650,
    wins: 10,
    losses: 15,
    walkovers: 1,
  },
  {
    name: "Adrian Bailey",
    alias: "Diga",
    gender: "Male",
    age: 41,
    email: "diga.bailey@gmail.com",
    phone: "+1 (246) 555-0116",
    eloRating: 1620,
    wins: 11,
    losses: 16,
    walkovers: 0,
  },
  {
    name: "Abigail Kiprotich",
    alias: "Lightning",
    gender: "Female",
    age: 26,
    email: "lightning.kip@gmail.com",
    phone: "+1 (246) 555-0117",
    eloRating: 1600,
    wins: 9,
    losses: 11,
    walkovers: 0,
  },
  {
    name: "Victor Ward",
    alias: "The Lion",
    gender: "Male",
    age: 44,
    email: "lion.ward@gmail.com",
    phone: "+1 (246) 555-0118",
    eloRating: 1580,
    wins: 8,
    losses: 18,
    walkovers: 3,
  },
  {
    name: "Ryan Brathwaite",
    alias: "The Kid",
    gender: "Male",
    age: 20,
    email: "kid.brath@gmail.com",
    phone: "+1 (246) 555-0119",
    eloRating: 1550,
    wins: 6,
    losses: 12,
    walkovers: 0,
  },
  {
    name: "Justin Carter",
    alias: "J-Card",
    gender: "Male",
    age: 25,
    email: "jcard.carter@gmail.com",
    phone: "+1 (246) 555-0120",
    eloRating: 1520,
    wins: 5,
    losses: 10,
    walkovers: 0,
  },
];

async function main() {
  console.log("Cleaning database...");
  await prisma.bracketNode.deleteMany();
  await prisma.match.deleteMany();
  await prisma.player.deleteMany();

  console.log("Seeding real life professional players...");
  const createdPlayers = [];
  for (const playerData of REAL_PLAYERS) {
    const player = await prisma.player.create({
      data: playerData,
    });
    createdPlayers.push(player);
  }

  // Seed standard completed/scheduled matches to populate the UI matches tab
  console.log("Seeding sample tournament/league matches...");
  const pVenom = createdPlayers[0];      // Mark Griffith
  const pNurse = createdPlayers[1];      // Shakeem Nurse
  const pLilMan = createdPlayers[2];     // Antoine Daniel
  const pEmpress = createdPlayers[6];    // Sheldene Walrond
  const pSlayer = createdPlayers[4];     // Dario Carter
  const pTiger = createdPlayers[7];      // Sherwin Cox

  // Match 1: Mark Venom Griffith vs Shakeem Nurse (Championship clash)
  await prisma.match.create({
    data: {
      round: 1,
      status: "COMPLETED",
      player1Id: pVenom.id,
      player2Id: pNurse.id,
      player1Score: 19,
      player2Score: 21, // Nurse won 21-19
      winnerId: pNurse.id,
    },
  });

  // Match 2: Sheldene Empress Walrond vs Antoine Lil Man Daniel (Exhibition)
  await prisma.match.create({
    data: {
      round: 1,
      status: "COMPLETED",
      player1Id: pEmpress.id,
      player2Id: pLilMan.id,
      player1Score: 21,
      player2Score: 18,
      winnerId: pEmpress.id,
    },
  });

  // Match 3: Dario Slayer Carter vs Sherwin Tiger Cox
  await prisma.match.create({
    data: {
      round: 2,
      status: "LIVE",
      player1Id: pSlayer.id,
      player2Id: pTiger.id,
      player1Score: 12,
      player2Score: 10,
    },
  });

  // Match 4: Mark Venom Griffith vs Antoine Lil Man Daniel (Upcoming)
  await prisma.match.create({
    data: {
      round: 1,
      status: "SCHEDULED",
      player1Id: pVenom.id,
      player2Id: pLilMan.id,
    },
  });

  console.log("Database successfully seeded with 20 real-life professional profiles!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
