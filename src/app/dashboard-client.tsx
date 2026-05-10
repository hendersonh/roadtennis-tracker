"use client";

import React, { useState, useTransition } from "react";
import { 
  Trophy, 
  Users, 
  Flame, 
  Plus, 
  Search, 
  ShieldAlert,
  Sparkles,
  Calendar,
  Check,
  RefreshCw
} from "lucide-react";
import { registerPlayer, finalizeMatch, generateTournament, resetTournament, getBracket } from "./actions";

interface Player {
  id: string;
  name: string;
  alias?: string | null;
  gender?: string | null;
  age?: number | null;
  eloRating: number;
  wins: number;
  losses: number;
  walkovers: number;
}

interface Match {
  id: string;
  round: number;
  status: string;
  player1Id: string | null;
  player2Id: string | null;
  player1Score: number | null;
  player2Score: number | null;
  walkover: boolean;
  winnerId: string | null;
  player1?: Player | null;
  player2?: Player | null;
}

interface BracketNode {
  id: string;
  round: number;
  position: number;
  matchId: string | null;
  parentId: string | null;
  match: Match | null;
}

interface DashboardClientProps {
  initialPlayers: Player[];
  initialMatches: Match[];
  initialBracketNodes?: BracketNode[];
}

export default function DashboardClient({ 
  initialPlayers, 
  initialMatches,
  initialBracketNodes = []
}: DashboardClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"leaderboard" | "matches" | "tournament">("leaderboard");
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [bracketNodes, setBracketNodes] = useState<BracketNode[]>(initialBracketNodes || []);
  
  // Tournament Seeder Wizard States
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [wizardSearchQuery, setWizardSearchQuery] = useState("");

  const [showAddModal, setShowAddModal] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerAlias, setNewPlayerAlias] = useState("");
  const [newPlayerGender, setNewPlayerGender] = useState("");
  const [newPlayerAge, setNewPlayerAge] = useState<number | "">("");
  const [newPlayerEmail, setNewPlayerEmail] = useState("");
  const [newPlayerPhone, setNewPlayerPhone] = useState("");
  
  // Match Finalization States
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [p1Score, setP1Score] = useState<number | "">("");
  const [p2Score, setP2Score] = useState<number | "">("");
  const [isWalkover, setIsWalkover] = useState(false);
  const [winnerId, setWinnerId] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  // Register New Player
  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;

    startTransition(async () => {
      try {
        const newlyCreated = await registerPlayer(newPlayerName, {
          alias: newPlayerAlias || null,
          gender: newPlayerGender || null,
          age: newPlayerAge ? Number(newPlayerAge) : null,
          email: newPlayerEmail || null,
          phone: newPlayerPhone || null,
        });
        setPlayers((prev) => [newlyCreated, ...prev]);
        setNewPlayerName("");
        setNewPlayerAlias("");
        setNewPlayerGender("");
        setNewPlayerAge("");
        setNewPlayerEmail("");
        setNewPlayerPhone("");
        setShowAddModal(false);
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Failed to register player.";
        alert(errMsg);
      }
    });
  };

  // Process Match Finalization
  const handleFinalizeMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMatch) return;

    const finalPlayer1Id = selectedMatch.player1Id;
    const finalPlayer2Id = selectedMatch.player2Id;
    if (!finalPlayer1Id || !finalPlayer2Id) return;

    setValidationError(null);

    startTransition(async () => {
      try {
        const inputWinnerId = winnerId || (p1Score && p2Score && p1Score > p2Score ? finalPlayer1Id : finalPlayer2Id);

        const result = await finalizeMatch({
          matchId: selectedMatch.id,
          status: isWalkover ? "WALKOVER" : "COMPLETED",
          player1Score: isWalkover ? null : Number(p1Score),
          player2Score: isWalkover ? null : Number(p2Score),
          winnerId: inputWinnerId,
        });

        // Update local client matches list atomically
        setMatches((prev) =>
          prev.map((m) => (m.id === selectedMatch.id ? { ...m, ...result.match } : m))
        );

        // Fetch refreshed player ratings
        setPlayers((prev) =>
          prev.map((p) => {
            if (p.id === finalPlayer1Id) {
              return {
                ...p,
                eloRating: p.eloRating + result.p1EloShift,
                wins: result.match.winnerId === p.id ? p.wins + 1 : p.wins,
                losses: result.match.winnerId !== p.id ? p.losses + 1 : p.losses,
              };
            }
            if (p.id === finalPlayer2Id) {
              return {
                ...p,
                eloRating: p.eloRating + result.p2EloShift,
                wins: result.match.winnerId === p.id ? p.wins + 1 : p.wins,
                losses: result.match.winnerId !== p.id ? p.losses + 1 : p.losses,
                walkovers: result.match.status === "WALKOVER" && result.match.winnerId !== p.id ? p.walkovers + 1 : p.walkovers,
              };
            }
            return p;
          }).sort((a, b) => b.eloRating - a.eloRating)
        );

        // Synchronize and update the entire bracket node tree state in real-time
        const freshBracket = await getBracket();
        setBracketNodes(freshBracket);

        // Clean up finalization states
        setSelectedMatch(null);
        setP1Score("");
        setP2Score("");
        setIsWalkover(false);
        setWinnerId("");
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Invalid match outcome scores.";
        setValidationError(errMsg);
      }
    });
  };

  const filteredPlayers = players.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Compute stats metrics dynamically
  const activePlayersCount = players.length;
  const systemWalkoversCount = matches.filter(m => m.status === "WALKOVER").length;
  const overallMatchesPlayed = matches.filter(m => m.status === "COMPLETED" || m.status === "WALKOVER").length;
  const walkoverPercentage = overallMatchesPlayed > 0 
    ? ((systemWalkoversCount / overallMatchesPlayed) * 100).toFixed(1) 
    : "0.0";

  // Compute distinct rounds in active tournament
  const tournamentRounds = Array.from(new Set(bracketNodes.map(node => node.round))).sort((a, b) => a - b);

  return (
    <div className="dashboard-layout" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Hero Header Section */}
      <header style={{ padding: "40px 24px 24px 24px", textAlign: "center", position: "relative", zIndex: 10 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
          <span className="badge badge-gold" style={{ fontSize: "0.8rem", letterSpacing: "0.1em" }}>
            <Sparkles size={14} style={{ marginRight: "4px" }} />
            BARBADOS TRADITION
          </span>
        </div>
        <h1 className="accent-glow-text" style={{ fontSize: "3.5rem", fontWeight: 800, color: "white", marginBottom: "8px" }}>
          ROAD TENNIS <span style={{ color: "hsl(var(--color-accent))" }}>TRACKER</span>
        </h1>
        <p style={{ color: "hsl(var(--text-secondary))", fontSize: "1.1rem", maxWidth: "600px", margin: "0 auto 32px auto" }}>
          Real-time ELO rankings, interactive tournament scheduling, and bracket structures with walkover-resistant scoring.
        </p>

        {/* Global Stats Grid */}
        <div className="dashboard-grid" style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 16px" }}>
          <div className="glass-panel" style={{ padding: "24px", textAlign: "left" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ color: "hsl(var(--text-secondary))", fontWeight: 500 }}>Active Players</span>
              <div style={{ background: "hsl(var(--color-primary) / 0.15)", padding: "8px", borderRadius: "8px", color: "hsl(var(--color-primary))" }}>
                <Users size={20} />
              </div>
            </div>
            <div data-testid="active-players-count" style={{ fontSize: "2.25rem", fontWeight: 800 }}>{activePlayersCount}</div>
            <p style={{ fontSize: "0.85rem", color: "hsl(var(--text-muted))", marginTop: "4px" }}>Connected to local SQLite database</p>
          </div>

          <div className="glass-panel" style={{ padding: "24px", textAlign: "left" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ color: "hsl(var(--text-secondary))", fontWeight: 500 }}>Championship Tournament</span>
              <div style={{ background: "hsl(var(--color-accent) / 0.15)", padding: "8px", borderRadius: "8px", color: "hsl(var(--color-accent))" }}>
                <Trophy size={20} />
              </div>
            </div>
            <div style={{ fontSize: "2.25rem", fontWeight: 800 }}>
              {bracketNodes.length > 0 ? "ACTIVE" : "STANDBY"}
            </div>
            <p style={{ fontSize: "0.85rem", color: bracketNodes.length > 0 ? "hsl(var(--color-accent))" : "hsl(var(--text-muted))", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
              {bracketNodes.length > 0 ? (
                <>
                  <span style={{ display: "inline-block", width: "8px", height: "8px", background: "hsl(var(--color-accent))", borderRadius: "50%", animation: "pulse 1.5s infinite" }}></span>
                  Seeded single-elimination bracket active
                </>
              ) : (
                "No active tournament brackets generated"
              )}
            </p>
          </div>

          <div className="glass-panel" style={{ padding: "24px", textAlign: "left" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ color: "hsl(var(--text-secondary))", fontWeight: 500 }}>Walkover Rate</span>
              <div style={{ background: "hsl(var(--color-neon-blue) / 0.15)", padding: "8px", borderRadius: "8px", color: "hsl(var(--color-neon-blue))" }}>
                <Flame size={20} />
              </div>
            </div>
            <div style={{ fontSize: "2.25rem", fontWeight: 800 }}>{walkoverPercentage}%</div>
            <p style={{ fontSize: "0.85rem", color: "hsl(var(--text-muted))", marginTop: "4px" }}>Protected by ADR-001 rules</p>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main style={{ flex: 1, maxWidth: "1100px", width: "100%", margin: "0 auto 48px auto", padding: "0 24px", position: "relative", zIndex: 10 }}>
        
        {/* Navigation Tabs and Controls */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px", marginBottom: "24px" }}>
          <div style={{ display: "flex", gap: "12px", background: "hsl(var(--bg-panel))", padding: "4px", borderRadius: "10px", border: "1px solid hsl(var(--border-color))" }}>
            <button 
              onClick={() => setActiveTab("leaderboard")}
              style={{
                background: activeTab === "leaderboard" ? "hsl(var(--bg-panel-hover))" : "transparent",
                color: activeTab === "leaderboard" ? "hsl(var(--color-accent))" : "hsl(var(--text-secondary))",
                border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: 600, transition: "all 0.2s"
              }}
            >
              Leaderboard
            </button>
            <button 
              onClick={() => setActiveTab("matches")}
              style={{
                background: activeTab === "matches" ? "hsl(var(--bg-panel-hover))" : "transparent",
                color: activeTab === "matches" ? "hsl(var(--color-accent))" : "hsl(var(--text-secondary))",
                border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: 600, transition: "all 0.2s"
              }}
            >
              Matches & Scheduling
            </button>
            <button 
              onClick={() => setActiveTab("tournament")}
              style={{
                background: activeTab === "tournament" ? "hsl(var(--bg-panel-hover))" : "transparent",
                color: activeTab === "tournament" ? "hsl(var(--color-accent))" : "hsl(var(--text-secondary))",
                border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: 600, transition: "all 0.2s"
              }}
            >
              Tournament Brackets
            </button>
          </div>

          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            {activeTab !== "tournament" && (
              <div style={{ position: "relative" }}>
                <input 
                  type="text" 
                  placeholder="Search players..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    background: "hsl(var(--bg-panel))",
                    border: "1px solid hsl(var(--border-color))",
                    borderRadius: "10px",
                    padding: "10px 16px 10px 36px",
                    color: "white",
                    fontSize: "0.9rem",
                    width: "220px",
                    outline: "none",
                    transition: "border-color 0.2s"
                  }}
                />
                <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "hsl(var(--text-muted))" }} />
              </div>
            )}

            <button className="btn-primary" onClick={() => setShowAddModal(true)}>
              <Plus size={16} />
              Add Player
            </button>
          </div>
        </div>

        {/* Tab Contents: Leaderboard */}
        {activeTab === "leaderboard" && (
          <div className="glass-panel animate-fade-in" style={{ padding: "8px", overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid hsl(var(--border-color))", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", textTransform: "uppercase" }}>
                    <th style={{ padding: "16px" }}>Rank</th>
                    <th style={{ padding: "16px" }}>Player</th>
                    <th style={{ padding: "16px" }}>Age</th>
                    <th style={{ padding: "16px" }}>Gender</th>
                    <th style={{ padding: "16px" }}>ELO Rating</th>
                    <th style={{ padding: "16px" }}>Record (W - L)</th>
                    <th style={{ padding: "16px" }}>Walkovers</th>
                    <th style={{ padding: "16px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.map((player, idx) => (
                    <tr key={player.id} style={{ borderBottom: "1px solid hsl(var(--border-color) / 0.5)", transition: "background 0.2s" }} className="table-row-hover">
                      <td style={{ padding: "16px", fontWeight: "bold" }}>
                        {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}`}
                      </td>
                      <td style={{ padding: "16px" }}>
                        <div style={{ fontWeight: 600 }}>{player.name}</div>
                        {player.alias && (
                          <div style={{ fontSize: "0.8rem", color: "hsl(var(--color-accent))", fontWeight: 500, marginTop: "2px" }}>
                            &quot;{player.alias}&quot;
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "16px", color: "hsl(var(--text-secondary))", fontWeight: 500 }}>
                        {player.age || "—"}
                      </td>
                      <td style={{ padding: "16px" }}>
                        {player.gender ? (
                          <span className={`badge ${player.gender.toLowerCase() === "female" ? "badge-pink" : "badge-blue"}`}>
                            {player.gender}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td style={{ padding: "16px", color: "hsl(var(--color-accent))", fontWeight: "bold", fontFamily: "var(--font-mono)" }}>
                        {Math.round(player.eloRating)}
                      </td>
                      <td style={{ padding: "16px" }}>
                        {player.wins} - {player.losses}
                      </td>
                      <td style={{ padding: "16px", color: player.walkovers > 0 ? "hsl(350, 100%, 60%)" : "hsl(var(--text-muted))" }}>
                        {player.walkovers}
                      </td>
                      <td style={{ padding: "16px" }}>
                        <span className="badge badge-blue">
                          {player.wins + player.losses + player.walkovers < 10 ? "Provisional" : player.eloRating >= 2000 ? "Master" : "Standard"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredPlayers.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ padding: "32px", textAlign: "center", color: "hsl(var(--text-muted))" }}>
                        No players found matching &quot;{searchQuery}&quot;
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab Contents: Matches & Scheduling */}
        {activeTab === "matches" && (
          <div className="animate-fade-in" style={{ display: "grid", gap: "16px" }}>
            {matches.map((match) => (
              <div key={match.id} className="glass-panel" style={{ padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px" }}>
                    <span className="badge badge-blue">Round {match.round}</span>
                    {match.status === "LIVE" && (
                      <span className="badge" style={{ background: "rgba(255, 191, 0, 0.1)", color: "hsl(var(--color-accent))", border: "1px solid hsl(var(--color-accent) / 0.25)" }}>
                        LIVE
                      </span>
                    )}
                    {match.status === "WALKOVER" && (
                      <span className="badge" style={{ background: "rgba(255, 0, 0, 0.1)", color: "#ff5555", border: "1px solid rgba(255, 0, 0, 0.2)" }}>
                        WALKOVER (FORFEIT)
                      </span>
                    )}
                    {match.status === "SCHEDULED" && (
                      <span className="badge" style={{ background: "rgba(255, 255, 255, 0.05)", color: "hsl(var(--text-muted))", border: "1px solid hsl(var(--border-color))" }}>
                        SCHEDULED
                      </span>
                    )}
                  </div>
                  
                  <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                    <span style={{ 
                      fontWeight: match.winnerId === match.player1Id ? "bold" : "normal",
                      color: match.winnerId === match.player1Id ? "hsl(var(--text-primary))" : "hsl(var(--text-secondary))"
                    }}>
                      {match.player1?.name || "TBD"}
                    </span>
                    <span style={{ color: "hsl(var(--text-muted))", fontSize: "0.85rem" }}>vs</span>
                    <span style={{ 
                      fontWeight: match.winnerId === match.player2Id ? "bold" : "normal",
                      color: match.winnerId === match.player2Id ? "hsl(var(--text-primary))" : "hsl(var(--text-secondary))"
                    }}>
                      {match.player2?.name || "TBD"}
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  {match.status === "COMPLETED" && (
                    <div style={{ fontFamily: "var(--font-mono)", fontWeight: "bold", fontSize: "1.1rem" }}>
                      {match.player1Score} - {match.player2Score}
                    </div>
                  )}
                  {match.status === "LIVE" && (
                    <div style={{ fontFamily: "var(--font-mono)", fontWeight: "bold", color: "hsl(var(--color-accent))", fontSize: "1.1rem" }}>
                      {match.player1Score} - {match.player2Score}
                    </div>
                  )}
                  {match.status === "WALKOVER" && (
                    <div style={{ color: "#ff5555" }}>
                      <ShieldAlert size={20} />
                    </div>
                  )}
                  {match.status === "SCHEDULED" && (
                    <button 
                      className="btn-accent" 
                      onClick={() => {
                        setSelectedMatch(match);
                        setP1Score("");
                        setP2Score("");
                        setIsWalkover(false);
                        setWinnerId("");
                        setValidationError(null);
                      }}
                      style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                    >
                      Finalize
                    </button>
                  )}
                </div>
              </div>
            ))}
            {matches.length === 0 && (
              <div className="glass-panel" style={{ padding: "32px", textAlign: "center", color: "hsl(var(--text-muted))" }}>
                <Calendar size={32} style={{ margin: "0 auto 12px auto", opacity: 0.5 }} />
                No tournament matches scheduled yet.
              </div>
            )}
          </div>
        )}

        {/* Tab Contents: Tournament Brackets */}
        {activeTab === "tournament" && (
          <div className="animate-fade-in" style={{ display: "grid", gap: "24px" }}>
            {bracketNodes.length === 0 ? (
              /* Tournament Setup Wizard Panel */
              <div className="glass-panel" style={{ padding: "32px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
                  <div style={{ background: "hsl(var(--color-accent) / 0.15)", padding: "12px", borderRadius: "12px", color: "hsl(var(--color-accent))" }}>
                    <Trophy size={28} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: "1.75rem", fontWeight: 800, color: "white" }}>Create Seeded Tournament Bracket</h3>
                    <p style={{ color: "hsl(var(--text-secondary))", fontSize: "0.9rem", marginTop: "4px" }}>
                      Select athletes to seed the single-elimination tournament tree. Byes are automatically generated and resolved.
                    </p>
                  </div>
                </div>

                {/* Checklist Controls */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", margin: "24px 0 16px 0", flexWrap: "wrap" }}>
                  <div style={{ position: "relative" }}>
                    <input 
                      type="text" 
                      placeholder="Filter players..." 
                      value={wizardSearchQuery}
                      onChange={(e) => setWizardSearchQuery(e.target.value)}
                      style={{
                        background: "hsl(var(--bg-panel))",
                        border: "1px solid hsl(var(--border-color))",
                        borderRadius: "10px",
                        padding: "10px 16px 10px 36px",
                        color: "white",
                        fontSize: "0.9rem",
                        width: "240px",
                        outline: "none"
                      }}
                    />
                    <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "hsl(var(--text-muted))" }} />
                  </div>

                  <div style={{ display: "flex", gap: "12px" }}>
                    <button 
                      type="button"
                      onClick={() => setSelectedPlayerIds(players.map(p => p.id))}
                      style={{
                        background: "hsl(var(--bg-panel))", border: "1px solid hsl(var(--border-color))", color: "white",
                        padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600, transition: "all 0.2s"
                      }}
                      className="btn-hover-opacity"
                    >
                      Select All
                    </button>
                    <button 
                      type="button"
                      onClick={() => setSelectedPlayerIds([])}
                      style={{
                        background: "hsl(var(--bg-panel))", border: "1px solid hsl(var(--border-color))", color: "white",
                        padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600, transition: "all 0.2s"
                      }}
                      className="btn-hover-opacity"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Athlete Grid Checkboxes */}
                <div style={{ 
                  display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "12px", 
                  maxHeight: "340px", overflowY: "auto", padding: "12px", background: "hsl(var(--bg-obsidian))", 
                  borderRadius: "10px", border: "1px solid hsl(var(--border-color))" 
                }}>
                  {players.filter(p => p.name.toLowerCase().includes(wizardSearchQuery.toLowerCase())).map(player => {
                    const isChecked = selectedPlayerIds.includes(player.id);
                    return (
                      <div 
                        key={player.id} 
                        onClick={() => {
                          setSelectedPlayerIds(prev => 
                            isChecked ? prev.filter(id => id !== player.id) : [...prev, player.id]
                          );
                        }}
                        style={{
                          padding: "12px 16px",
                          background: isChecked ? "hsl(var(--color-primary) / 0.1)" : "hsl(var(--bg-panel))",
                          border: isChecked ? "1px solid hsl(var(--color-primary))" : "1px solid hsl(var(--border-color))",
                          borderRadius: "8px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          transition: "all 0.15s ease-in-out"
                        }}
                        className="player-seeder-card"
                      >
                        <div>
                          <div style={{ color: "white", fontWeight: 600, fontSize: "0.95rem" }}>{player.name}</div>
                          <div style={{ color: "hsl(var(--color-accent))", fontSize: "0.8rem", marginTop: "2px", fontWeight: "bold", fontFamily: "var(--font-mono)" }}>
                            {Math.round(player.eloRating)} ELO
                          </div>
                        </div>
                        <div style={{
                          width: "20px", height: "20px", borderRadius: "4px",
                          border: "2px solid " + (isChecked ? "hsl(var(--color-primary))" : "hsl(var(--text-muted))"),
                          background: isChecked ? "hsl(var(--color-primary))" : "transparent",
                          display: "flex", alignItems: "center", justifyContent: "center", color: "white"
                        }}>
                          {isChecked && <Check size={14} strokeWidth={3} />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Setup Action Trigger */}
                <div style={{ marginTop: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
                  <span style={{ color: "hsl(var(--text-secondary))", fontSize: "0.9rem" }}>
                    Selected: <strong style={{ color: "white" }}>{selectedPlayerIds.length}</strong> registered athletes (minimum 2 required)
                  </span>
                  <button 
                    onClick={async () => {
                      if (selectedPlayerIds.length < 2) return;
                      startTransition(async () => {
                        try {
                          await generateTournament(selectedPlayerIds);
                          const freshBracket = await getBracket();
                          setBracketNodes(freshBracket);
                        } catch (err: unknown) {
                          alert(err instanceof Error ? err.message : "Tournament generation failed.");
                        }
                      });
                    }}
                    className="btn-accent"
                    disabled={selectedPlayerIds.length < 2 || isPending}
                    style={{ padding: "12px 28px", fontSize: "0.95rem" }}
                  >
                    {isPending ? "Constructing Bracket..." : "Generate Seeding Bracket"}
                  </button>
                </div>
              </div>
            ) : (
              /* Active Scrolling CSS Tournament Tree Visualizer */
              <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                <div className="glass-panel" style={{ padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
                  <div>
                    <h3 style={{ fontSize: "1.5rem", fontWeight: 800, color: "white" }}>Active Championship Tree</h3>
                    <p style={{ color: "hsl(var(--text-muted))", fontSize: "0.85rem", marginTop: "4px" }}>
                      Seeded by player ELO. Select any scheduled active card to finalize sets and promote winners.
                    </p>
                  </div>
                  <button 
                    onClick={async () => {
                      if (confirm("Are you sure you want to completely wipe the current active tournament bracket? This will permanently delete tournament match records.")) {
                        startTransition(async () => {
                          try {
                            await resetTournament();
                            setBracketNodes([]);
                            setSelectedPlayerIds([]);
                          } catch (err: unknown) {
                            alert(err instanceof Error ? err.message : "Reset failed.");
                          }
                        });
                      }
                    }}
                    style={{
                      background: "rgba(255, 0, 0, 0.1)", border: "1px solid rgba(255, 0, 0, 0.25)", color: "#ff5555",
                      padding: "10px 18px", borderRadius: "8px", cursor: "pointer", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px"
                    }}
                    disabled={isPending}
                  >
                    <RefreshCw size={16} />
                    Reset Tournament fresh
                  </button>
                </div>

                {/* Horizontal Scrolling Board Columns */}
                <div style={{
                  display: "flex", gap: "48px", overflowX: "auto", padding: "24px 16px 32px 16px",
                  background: "hsl(var(--bg-obsidian))", borderRadius: "12px", border: "1px solid hsl(var(--border-color))",
                  minHeight: "520px"
                }}>
                  {tournamentRounds.map(roundNum => {
                    const roundNodes = bracketNodes.filter(n => n.round === roundNum);
                    return (
                      <div 
                        key={roundNum} 
                        style={{
                          display: "flex", flexDirection: "column", justifyContent: "space-around",
                          minWidth: "280px", gap: "24px", position: "relative"
                        }}
                      >
                        {/* Column Round Label Header */}
                        <h4 style={{
                          textAlign: "center", color: "hsl(var(--color-accent))", background: "hsl(var(--bg-panel))",
                          border: "1px solid hsl(var(--border-color))", borderRadius: "8px", padding: "10px 16px",
                          fontSize: "0.85rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em",
                          position: "sticky", top: 0, zIndex: 5, boxShadow: "0 4px 12px rgba(0,0,0,0.4)"
                        }}>
                          {roundNum === tournamentRounds.length ? "🏆 Grand Final" : `Round ${roundNum}`}
                        </h4>

                        {/* Round Match Node Cards */}
                        {roundNodes.map(node => {
                          const match = node.match;
                          if (!match) return null;

                          const p1 = match.player1;
                          const p2 = match.player2;

                          // Bye match verification
                          const isBye = match.status === "COMPLETED" && (p1 === null || p2 === null) && match.winnerId !== null;
                          const winnerName = isBye ? (p1?.name || p2?.name || "Player") : "";

                          return (
                            <div 
                              key={node.id} 
                              style={{
                                padding: "16px",
                                background: isBye ? "hsl(var(--bg-panel) / 0.4)" : "hsl(var(--bg-panel))",
                                border: isBye ? "1px dashed hsl(var(--border-color))" : "1px solid hsl(var(--border-color))",
                                borderRadius: "10px",
                                boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                                opacity: isBye ? 0.75 : 1,
                                display: "flex",
                                flexDirection: "column",
                                gap: "12px",
                                transition: "all 0.2s ease-in-out",
                                cursor: (!isBye && match.status === "SCHEDULED") ? "pointer" : "default"
                              }}
                              className={(!isBye && match.status === "SCHEDULED") ? "bracket-card" : ""}
                              onClick={() => {
                                if (!isBye && match.status === "SCHEDULED") {
                                  setSelectedMatch(match);
                                  setP1Score("");
                                  setP2Score("");
                                  setIsWalkover(false);
                                  setWinnerId("");
                                  setValidationError(null);
                                }
                              }}
                            >
                              {/* Position and Status metadata */}
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem" }}>
                                <span style={{ color: "hsl(var(--text-muted))", fontWeight: 600 }}>
                                  Match {node.position + 1}
                                </span>
                                {isBye ? (
                                  <span className="badge badge-gold" style={{ fontSize: "0.7rem", padding: "2px 6px" }}>BYE ADVANCE</span>
                                ) : match.status === "COMPLETED" ? (
                                  <span className="badge badge-blue" style={{ fontSize: "0.7rem", padding: "2px 6px" }}>FINISHED</span>
                                ) : match.status === "WALKOVER" ? (
                                  <span className="badge" style={{ fontSize: "0.7rem", padding: "2px 6px", background: "rgba(255, 0, 0, 0.1)", color: "#ff5555" }}>WALKOVER</span>
                                ) : (
                                  <span className="badge" style={{ fontSize: "0.7rem", padding: "2px 6px", background: "rgba(255, 191, 0, 0.1)", color: "hsl(var(--color-accent))" }}>ACTIVE</span>
                                )}
                              </div>

                              {/* Card Player Name / Score Rows */}
                              {isBye ? (
                                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                  <div style={{ color: "white", fontWeight: "bold", fontSize: "0.95rem" }}>
                                    {winnerName}
                                  </div>
                                  <div style={{ fontSize: "0.8rem", color: "hsl(var(--text-muted))" }}>First-Round Bye Advancement</div>
                                </div>
                              ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                                  
                                  {/* Player 1 Slot */}
                                  <div style={{
                                    display: "flex", justifyContent: "space-between", alignItems: "center",
                                    fontWeight: (match.winnerId && match.winnerId === p1?.id) ? "bold" : "normal",
                                    color: (match.winnerId && match.winnerId === p1?.id) ? "hsl(var(--color-accent))" : (p1 ? "white" : "hsl(var(--text-muted))")
                                  }}>
                                    <span style={{ fontSize: "0.9rem", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "180px" }}>
                                      {p1 ? p1.name : "Waiting..."}
                                    </span>
                                    {p1 && (
                                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.95rem", paddingLeft: "12px" }}>
                                        {match.status === "COMPLETED" ? match.player1Score : `(${Math.round(p1.eloRating)})`}
                                      </span>
                                    )}
                                  </div>

                                  <div style={{ borderTop: "1px solid hsl(var(--border-color) / 0.2)" }}></div>

                                  {/* Player 2 Slot */}
                                  <div style={{
                                    display: "flex", justifyContent: "space-between", alignItems: "center",
                                    fontWeight: (match.winnerId && match.winnerId === p2?.id) ? "bold" : "normal",
                                    color: (match.winnerId && match.winnerId === p2?.id) ? "hsl(var(--color-accent))" : (p2 ? "white" : "hsl(var(--text-muted))")
                                  }}>
                                    <span style={{ fontSize: "0.9rem", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "180px" }}>
                                      {p2 ? p2.name : "Waiting..."}
                                    </span>
                                    {p2 && (
                                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.95rem", paddingLeft: "12px" }}>
                                        {match.status === "COMPLETED" ? match.player2Score : `(${Math.round(p2.eloRating)})`}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer Section */}
      <footer style={{ borderTop: "1px solid hsl(var(--border-color))", padding: "24px", textAlign: "center", color: "hsl(var(--text-muted))", fontSize: "0.85rem" }}>
        <p>© 2026 Road Tennis Tracker. Handcrafted in the spirit of Barbados.</p>
        <p style={{ marginTop: "4px" }}>Next.js App Router • Prisma • SQLite database connected</p>
      </footer>

      {/* Register New Athlete Modal */}
      {showAddModal && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000
        }}>
          <div className="glass-panel animate-fade-in" style={{ width: "100%", maxWidth: "450px", padding: "32px", background: "hsl(var(--bg-panel))" }}>
            <h3 style={{ fontSize: "1.5rem", marginBottom: "16px", color: "white" }}>Register New Athlete</h3>
            <form onSubmit={handleAddPlayer}>
              <div style={{ marginBottom: "16px" }}>
                <label htmlFor="player-name-input" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Player Full Name</label>
                <input 
                  id="player-name-input"
                  type="text" 
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="e.g. Mark Griffith"
                  required
                  style={{
                    width: "100%",
                    background: "hsl(var(--bg-obsidian))",
                    border: "1px solid hsl(var(--border-color))",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    color: "white",
                    fontSize: "0.95rem",
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ marginBottom: "16px" }}>
                <label htmlFor="player-alias-input" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Alias / Nickname</label>
                <input 
                  id="player-alias-input"
                  type="text" 
                  value={newPlayerAlias}
                  onChange={(e) => setNewPlayerAlias(e.target.value)}
                  placeholder="e.g. Venom"
                  style={{
                    width: "100%",
                    background: "hsl(var(--bg-obsidian))",
                    border: "1px solid hsl(var(--border-color))",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    color: "white",
                    fontSize: "0.95rem",
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
                <div style={{ flex: 1 }}>
                  <label htmlFor="player-age-input" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Age</label>
                  <input 
                    id="player-age-input"
                    type="number" 
                    value={newPlayerAge}
                    onChange={(e) => setNewPlayerAge(e.target.value === "" ? "" : Number(e.target.value))}
                    placeholder="e.g. 28"
                    min="1"
                    max="120"
                    style={{
                      width: "100%",
                      background: "hsl(var(--bg-obsidian))",
                      border: "1px solid hsl(var(--border-color))",
                      borderRadius: "8px",
                      padding: "10px 12px",
                      color: "white",
                      fontSize: "0.95rem",
                      outline: "none"
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label htmlFor="player-gender-select" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Gender</label>
                  <select 
                    id="player-gender-select"
                    value={newPlayerGender}
                    onChange={(e) => setNewPlayerGender(e.target.value)}
                    style={{
                      width: "100%",
                      background: "hsl(var(--bg-obsidian))",
                      border: "1px solid hsl(var(--border-color))",
                      borderRadius: "8px",
                      padding: "10px 12px",
                      color: "white",
                      fontSize: "0.95rem",
                      outline: "none"
                    }}
                  >
                    <option value="" style={{ background: "hsl(var(--bg-panel))" }}>Select Gender</option>
                    <option value="Male" style={{ background: "hsl(var(--bg-panel))" }}>Male</option>
                    <option value="Female" style={{ background: "hsl(var(--bg-panel))" }}>Female</option>
                    <option value="Other" style={{ background: "hsl(var(--bg-panel))" }}>Other</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: "16px" }}>
                <label htmlFor="player-email-input" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Email Address (Private PII)</label>
                <input 
                  id="player-email-input"
                  type="email" 
                  value={newPlayerEmail}
                  onChange={(e) => setNewPlayerEmail(e.target.value)}
                  placeholder="e.g. venom.griffith@gmail.com"
                  style={{
                    width: "100%",
                    background: "hsl(var(--bg-obsidian))",
                    border: "1px solid hsl(var(--border-color))",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    color: "white",
                    fontSize: "0.95rem",
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ marginBottom: "24px" }}>
                <label htmlFor="player-phone-input" style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 500 }}>Phone Number (Private PII)</label>
                <input 
                  id="player-phone-input"
                  type="text" 
                  value={newPlayerPhone}
                  onChange={(e) => setNewPlayerPhone(e.target.value)}
                  placeholder="e.g. +1 (246) 555-0101"
                  style={{
                    width: "100%",
                    background: "hsl(var(--bg-obsidian))",
                    border: "1px solid hsl(var(--border-color))",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    color: "white",
                    fontSize: "0.95rem",
                    outline: "none"
                  }}
                />
              </div>
              
              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button 
                  type="button" 
                  onClick={() => setShowAddModal(false)}
                  style={{
                    background: "transparent", border: "1px solid hsl(var(--border-color))", color: "hsl(var(--text-secondary))",
                    padding: "10px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: 600
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-accent" disabled={isPending}>
                  {isPending ? "Registering..." : "Register Player"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Finalize Match Scoring Modal */}
      {selectedMatch && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000
        }}>
          <div className="glass-panel animate-fade-in" style={{ width: "100%", maxWidth: "480px", padding: "32px", background: "hsl(var(--bg-panel))" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <Trophy size={20} style={{ color: "hsl(var(--color-accent))" }} />
              <h3 style={{ fontSize: "1.5rem", color: "white" }}>Finalize Set Outcome</h3>
            </div>
            
            <p style={{ color: "hsl(var(--text-secondary))", fontSize: "0.9rem", marginBottom: "20px" }}>
              Record match results between **{selectedMatch.player1?.name}** and **{selectedMatch.player2?.name}**.
            </p>

            <form onSubmit={handleFinalizeMatch}>
              
              {/* Walkover / Forfeit Toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "rgba(255,255,255,0.03)", padding: "12px", borderRadius: "8px", border: "1px solid hsl(var(--border-color))", marginBottom: "20px" }}>
                <input 
                  type="checkbox" 
                  id="walkover-toggle"
                  checked={isWalkover}
                  onChange={(e) => {
                    setIsWalkover(e.target.checked);
                    if (e.target.checked) {
                      setP1Score("");
                      setP2Score("");
                    }
                  }}
                  style={{ width: "18px", height: "18px", accentColor: "hsl(var(--color-accent))", cursor: "pointer" }}
                />
                <label htmlFor="walkover-toggle" style={{ fontWeight: 600, color: "white", cursor: "pointer", fontSize: "0.9rem" }}>
                  This match is a Walkover / Concession (Forfeit)
                </label>
              </div>

              {!isWalkover ? (
                /* Scores Input Grid */
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
                  <div>
                    <label style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "8px" }}>
                      {selectedMatch.player1?.name}&apos;s Score
                    </label>
                    <input 
                      type="number" 
                      min="0"
                      required
                      value={p1Score}
                      onChange={(e) => setP1Score(e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="e.g. 21"
                      style={{
                        width: "100%", background: "hsl(var(--bg-obsidian))", border: "1px solid hsl(var(--border-color))",
                        borderRadius: "8px", padding: "12px", color: "white", fontSize: "1.1rem", outline: "none", textAlign: "center"
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "8px" }}>
                      {selectedMatch.player2?.name}&apos;s Score
                    </label>
                    <input 
                      type="number" 
                      min="0"
                      required
                      value={p2Score}
                      onChange={(e) => setP2Score(e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="e.g. 19"
                      style={{
                        width: "100%", background: "hsl(var(--bg-obsidian))", border: "1px solid hsl(var(--border-color))",
                        borderRadius: "8px", padding: "12px", color: "white", fontSize: "1.1rem", outline: "none", textAlign: "center"
                      }}
                    />
                  </div>
                </div>
              ) : (
                /* Winner Select Box (Only needed when walkover is checked) */
                <div style={{ marginBottom: "20px" }}>
                  <label style={{ display: "block", color: "hsl(var(--text-secondary))", fontSize: "0.85rem", marginBottom: "8px" }}>
                    Select Declared Winner
                  </label>
                  <select 
                    required
                    value={winnerId}
                    onChange={(e) => setWinnerId(e.target.value)}
                    style={{
                      width: "100%", background: "hsl(var(--bg-obsidian))", border: "1px solid hsl(var(--border-color))",
                      borderRadius: "8px", padding: "12px", color: "white", fontSize: "0.95rem", outline: "none"
                    }}
                  >
                    <option value="">-- Choose Winner --</option>
                    <option value={selectedMatch.player1Id || ""}>{selectedMatch.player1?.name} (Wins by Walkover)</option>
                    <option value={selectedMatch.player2Id || ""}>{selectedMatch.player2?.name} (Wins by Walkover)</option>
                  </select>
                </div>
              )}

              {/* Error feedback rendering */}
              {validationError && (
                <div style={{
                  display: "flex", gap: "8px", background: "rgba(255, 0, 0, 0.08)", border: "1px solid rgba(255, 0, 0, 0.2)",
                  borderRadius: "8px", padding: "12px", color: "#ff6666", fontSize: "0.85rem", marginBottom: "20px"
                }}>
                  <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                  <div>{validationError}</div>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button 
                  type="button" 
                  onClick={() => setSelectedMatch(null)}
                  style={{
                    background: "transparent", border: "1px solid hsl(var(--border-color))", color: "hsl(var(--text-secondary))",
                    padding: "10px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: 600
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-accent" disabled={isPending}>
                  {isPending ? "Finalizing..." : "Submit Match Result"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global CSS Inject */}
      <style jsx global>{`
        .table-row-hover:hover {
          background-color: hsl(var(--bg-panel-hover) / 0.3) !important;
        }
        .player-seeder-card:hover {
          background-color: hsl(var(--bg-panel-hover) / 0.7) !important;
          border-color: hsl(var(--color-primary) / 0.5) !important;
          transform: translateY(-1px);
        }
        .bracket-card {
          cursor: pointer;
        }
        .bracket-card:hover {
          background-color: hsl(var(--bg-panel-hover)) !important;
          border-color: hsl(var(--color-accent)) !important;
          transform: translateY(-2px);
          box-shadow: 0 8px 30px rgba(255, 191, 0, 0.15) !important;
        }
        .btn-hover-opacity:hover {
          opacity: 0.9;
        }
        @keyframes pulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(255, 191, 0, 0.4); }
          70% { transform: scale(1); box-shadow: 0 0 0 10px rgba(255, 191, 0, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(255, 191, 0, 0); }
        }
      `}</style>
    </div>
  );
}
