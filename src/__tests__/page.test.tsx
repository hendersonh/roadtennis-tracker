import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import DashboardClient from "../app/dashboard-client";
import { describe, it, expect } from "vitest";

const INITIAL_PLAYERS = [
  { id: "p1", name: "Mark 'Bull' Williams", eloRating: 2180, wins: 45, losses: 3, walkovers: 0 },
  { id: "p2", name: "Antoine 'Suga' Daniel", eloRating: 2125, wins: 40, losses: 5, walkovers: 1 },
  { id: "p3", name: "Dario 'Slayer' Carter", eloRating: 2045, wins: 32, losses: 8, walkovers: 0 },
  { id: "p4", name: "Kim 'Flash' Holder", eloRating: 1980, wins: 28, losses: 10, walkovers: 0 },
  { id: "p5", name: "Sherwin 'Tiger' Cox", eloRating: 1895, wins: 24, losses: 12, walkovers: 2 },
];

const MOCK_MATCHES = [
  { 
    id: "m1", 
    round: 1, 
    status: "COMPLETED", 
    player1Id: "p1", 
    player2Id: "p4", 
    player1Score: 21, 
    player2Score: 15, 
    walkover: false, 
    winnerId: "p1",
    player1: INITIAL_PLAYERS[0],
    player2: INITIAL_PLAYERS[3]
  },
  { 
    id: "m2", 
    round: 1, 
    status: "COMPLETED", 
    player1Id: "p5", 
    player2Id: "p2", 
    player1Score: 9, 
    player2Score: 21, 
    walkover: false, 
    winnerId: "p2",
    player1: INITIAL_PLAYERS[4],
    player2: INITIAL_PLAYERS[1]
  },
  { 
    id: "m3", 
    round: 2, 
    status: "LIVE", 
    player1Id: "p1", 
    player2Id: "p2", 
    player1Score: 18, 
    player2Score: 17, 
    walkover: false, 
    winnerId: null,
    player1: INITIAL_PLAYERS[0],
    player2: INITIAL_PLAYERS[1]
  },
  { 
    id: "m4", 
    round: 1, 
    status: "WALKOVER", 
    player1Id: "p3", 
    player2Id: "p5", 
    player1Score: null, 
    player2Score: null, 
    walkover: true, 
    winnerId: "p3",
    player1: INITIAL_PLAYERS[2],
    player2: INITIAL_PLAYERS[4]
  },
];

describe("Road Tennis Tracker Dashboard", () => {
  it("renders the dashboard initial state correctly", () => {
    render(<DashboardClient initialPlayers={INITIAL_PLAYERS} initialMatches={MOCK_MATCHES} />);

    // Assert main titles and brand details
    expect(screen.getByText("ROAD TENNIS")).toBeInTheDocument();
    expect(screen.getByText("TRACKER")).toBeInTheDocument();
    expect(screen.getByText(/BARBADOS TRADITION/i)).toBeInTheDocument();

    // Assert global statistics grids
    expect(screen.getByText("Active Players")).toBeInTheDocument();
    expect(screen.getByText("Championship Tournament")).toBeInTheDocument();
    expect(screen.getByText("Walkover Rate")).toBeInTheDocument();

    // Default starting player count should be 5
    expect(screen.getByTestId("active-players-count")).toHaveTextContent("5");

    // Assert players list rendered in leaderboard table
    expect(screen.getByText("Mark 'Bull' Williams")).toBeInTheDocument();
    expect(screen.getByText("Antoine 'Suga' Daniel")).toBeInTheDocument();
    expect(screen.getByText("Sherwin 'Tiger' Cox")).toBeInTheDocument();

    // Matches should not be visible by default
    expect(screen.queryByText("Round 1")).not.toBeInTheDocument();
  });

  it("handles switching active tabs between Leaderboard and Matches", () => {
    render(<DashboardClient initialPlayers={INITIAL_PLAYERS} initialMatches={MOCK_MATCHES} />);

    // Click on 'Matches & Scheduling' tab button using regex to match accessible name robustly
    const matchesTabBtn = screen.getByRole("button", { name: /Matches & Scheduling/i });
    fireEvent.click(matchesTabBtn);

    // Verify matches feed is now displayed
    expect(screen.getByText("Round 2")).toBeInTheDocument();
    expect(screen.getAllByText("Round 1").length).toBeGreaterThan(0);
    expect(screen.getByText("WALKOVER (FORFEIT)")).toBeInTheDocument();

    // Leaderboard columns should no longer be visible
    expect(screen.queryByText("Record (W - L)")).not.toBeInTheDocument();

    // Switch back to Leaderboard
    const leaderboardTabBtn = screen.getByRole("button", { name: /Leaderboard/i });
    fireEvent.click(leaderboardTabBtn);

    // Leaderboard table header and players should return
    expect(screen.getByText("Record (W - L)")).toBeInTheDocument();
    expect(screen.getByText("Mark 'Bull' Williams")).toBeInTheDocument();
    expect(screen.queryByText("WALKOVER (FORFEIT)")).not.toBeInTheDocument();
  });

  it("filters player list based on the search query", () => {
    render(<DashboardClient initialPlayers={INITIAL_PLAYERS} initialMatches={MOCK_MATCHES} />);

    const searchInput = screen.getByPlaceholderText("Search players...");

    // Filter to show only 'Bull'
    fireEvent.change(searchInput, { target: { value: "Bull" } });

    expect(screen.getByText("Mark 'Bull' Williams")).toBeInTheDocument();
    expect(screen.queryByText("Antoine 'Suga' Daniel")).not.toBeInTheDocument();
    expect(screen.queryByText("Sherwin 'Tiger' Cox")).not.toBeInTheDocument();

    // Filter by case-insensitive name
    fireEvent.change(searchInput, { target: { value: "suga" } });

    expect(screen.getByText("Antoine 'Suga' Daniel")).toBeInTheDocument();
    expect(screen.queryByText("Mark 'Bull' Williams")).not.toBeInTheDocument();

    // Filter with no matches
    fireEvent.change(searchInput, { target: { value: "Unknown Player 123" } });

    expect(screen.getByText(/No players found matching "Unknown Player 123"/i)).toBeInTheDocument();
    expect(screen.queryByText("Antoine 'Suga' Daniel")).not.toBeInTheDocument();
    expect(screen.queryByText("Mark 'Bull' Williams")).not.toBeInTheDocument();
  });

  it("handles the complete Athlete Registration Modal flow", () => {
    render(<DashboardClient initialPlayers={INITIAL_PLAYERS} initialMatches={MOCK_MATCHES} />);

    // Click to open 'Add Player' modal
    const addPlayerBtn = screen.getByRole("button", { name: /Add Player/i });
    fireEvent.click(addPlayerBtn);

    // Assert registration modal renders with headers and form
    expect(screen.getByText("Register New Athlete")).toBeInTheDocument();

    const inputName = screen.getByLabelText(/Player Full Name/i);
    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });

    // Scenario 1: Fill name and click Cancel (modal should close, player not added)
    fireEvent.change(inputName, { target: { value: "Cancel Player" } });
    fireEvent.click(cancelBtn);

    expect(screen.queryByText("Register New Athlete")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancel Player")).not.toBeInTheDocument();
  });

  it("prevents submitting empty player registration names", () => {
    render(<DashboardClient initialPlayers={INITIAL_PLAYERS} initialMatches={MOCK_MATCHES} />);

    const addPlayerBtn = screen.getByRole("button", { name: /Add Player/i });
    fireEvent.click(addPlayerBtn);

    const inputName = screen.getByLabelText(/Player Full Name/i);
    fireEvent.change(inputName, { target: { value: "   " } }); // Empty / whitespace-only name

    const submitBtn = screen.getByRole("button", { name: /Register Player/i });
    fireEvent.click(submitBtn);

    // Modal should stay open since we prevent registering whitespace-only athletes
    expect(screen.getByText("Register New Athlete")).toBeInTheDocument();

    // Close modal cleanly
    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);
  });
});
