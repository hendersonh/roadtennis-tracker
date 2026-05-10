import React from "react";
import { getPlayers, getMatches, getBracket } from "./actions";
import DashboardClient from "./dashboard-client";

// Turn into a fully server-rendered landing page (dynamic data fetching)
export const dynamic = "force-dynamic";

export default async function Home() {
  const players = await getPlayers();
  const matches = await getMatches();
  const bracketNodes = await getBracket();

  return (
    <DashboardClient 
      initialPlayers={players} 
      initialMatches={matches} 
      initialBracketNodes={bracketNodes} 
    />
  );
}
