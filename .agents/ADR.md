# Architecture Decision Records (ADR)

## ADR-001: Global Ranking & Walkover Protection Logic

**Status: ACCEPTED**  
**Date: 2026-05-10**  
**Deciders: Antigravity & User**

---

### Context
Road Tennis requires a fair, robust, and cheat-proof mathematical rating engine to rank athletes. To support real-time leaderboard standings, the system must:
1. Instantly calculate rating shifts after match completions.
2. Mitigate strategic manipulation (e.g., players forfeiting matches to dodge tough opponents, or inflating ratings artificially).
3. Handle new players vs. experienced masters fairly.
4. Integrate transactionally with SQLite (`dev.db` and `test.db`).

---

### Decision Drivers
* **Type Safety & Schema Integrity**: Every calculation and input must be robustly validated.
* **No-Scan Performance**: ELO rating updates and leaderboard lookups must complete in `< 200ms` with 100% index coverage.
* **Mathematical Accuracy**: Ratings must accurately reflect on-court performance and prevent inflation.

---

### Decided Architecture & Formulas

We will implement a modular rating engine split into two files under `/src/backend/rankings/`:

#### 1. Pure Mathematical Engine (`/src/backend/rankings/elo.ts`)
* **Standard ELO Probability Formula**:
  $$E_1 = \frac{1}{1 + 10^{(R_2 - R_1)/400}}$$
  $$E_2 = \frac{1}{1 + 10^{(R_1 - R_2)/400}}$$
* **Dynamic K-Factor Strategy**:
  * **Provisional Players** (total matches played < 10): $K = 40$.
  * **Standard Active Players**: $K = 32$.
  * **Masters / Elite Players** ($ELO > 2000$): $K = 16$ (prevents highly erratic swings at the top).
* **ELO Rating Shift Formula**:
  $$R_1' = R_1 + K_1 \times (S_1 - E_1)$$
  $$R_2' = R_2 + K_2 \times (S_2 - E_2)$$
  *(where $S_1, S_2$ represent actual score indicators: $1$ for win, $0$ for loss)*

#### 2. Walkover Protection Rule (Complete Rating Protection)
* If a match result is updated as a **Walkover (Forfeit)**:
  * **Winner ELO Change**: $0$
  * **Loser ELO Change**: $0$
  * **Winner Statistics**: `wins` incremented by $1$.
  * **Loser Statistics**: `losses` incremented by $1$, and `walkovers` (conceded/forfeited) incremented by $1$.
  * *Rationale*: Keeping ELO completely unaffected for unplayed matches maintains rating integrity and completely eliminates strategic dodge/forfeit exploits.

#### 3. Database Orchestration Service (`/src/backend/rankings/service.ts`)
* Leverages Prisma in a single nested transaction (`prisma.$transaction`) to:
  1. Validate score and status inputs using Zod.
  2. Fetch match and participant details using indexed lookups.
  3. Calculate dynamic ELO shifts using `elo.ts`.
  4. Atomically persist changes to both Player stats and Match results.

---

### Consequences

* **Positive**:
  * High mathematical precision for standings.
  * No rating inflation from forfeits.
  * Rapid rating exploration for provisional athletes.
  * 100% testable mathematics isolated from database infrastructure.
* **Negative**:
  * Players who win via walkover do not get ELO satisfaction (compensated by progressing in the bracket).

---

## ADR-002: Native AG/AGK Memory & Handoff Protocol

**Status: ACCEPTED**  
**Date: 2026-05-10**  
**Deciders: Antigravity & User**

---

### Context
When transitioning between AI coding sessions, agents start with empty short-term chat history. Previously, this required scanning the filesystem and reading multiple files to reconstruct current task states, costing thousands of redundant tokens and creating a "discovery lag". To optimize token economy and build an instant handoff trust-bridge, we need to enforce a structured context-save at shutdown and context-load at startup.

---

### Decision Drivers
* **Token Economy**: Minimize expensive token expenditure on initial repository scanning.
* **No Codebase Pollution**: Do not write redundant bash/Node.js scripts inside the workspace to automate AG framework routines.
* **Seamless Context Persistence**: Restorability of task checklists, pending decisions, and database states across agent handoffs in a single operation.

---

### Decided Architecture

We will implement the `/brain-read` (Startup) and `/brain-write` (Shutdown) hooks defined in `manifest.json` as **Cognitive Agent Directives** natively processed by the AI model using MCP tools:

#### 1. Short-Term Local Synchronization (Workspace)
* The agent reads and maintains local metadata in:
  * `.agent/session-context.md` (Current high-level status, directory state, blockages)
  * `.agent/scratchpad.md` (Active, immediate thoughts and checklists)
  * `.agent/AGENT_MAP.yaml` (Asset/architectural tracking)

#### 2. Long-Term Persistence (MCP Store)
* **On Startup (`/brain-read`)**: The very first action the agent executes is a `memory_read` tool call for key `roadtennis:status` on the `agent-memory` MCP server. The returned content is immediately written back locally to `.agent/session-context.md`.
* **On Shutdown (`/brain-write`)**: Before concluding the session or task, the agent compiles the updated task checklists and local state, then executes a `memory_write` tool call to overwrite `roadtennis:status` on the `agent-memory` MCP database.

---

### Consequences

* **Positive**:
  * **Token Efficiency**: Reconstructing full project state requires a single light-weight database lookup, saving thousands of tokens.
  * **Zero Code Pollution**: No custom local scripts or node wrapper binaries cluttering the workspace.
  * **Strong Alignment**: Follows standard AGK/AG lifecycle practices natively.
* **Negative**:
  * Relies on the active state of the `agent-memory` MCP server being available and initialized in the runtime.

---

## ADR-003: Player Model Schema Expansion

**Status: ACCEPTED**  
**Date: 2026-05-10**  
**Deciders: Antigravity & User**

---

### Decision Statement (Y-Statement)

In the context of **supporting authentic demographic profiles for 20 real Barbados players on the standings board**,
facing **the need to store aliases, genders, ages, and private contact information (emails, phones)**,
we decided to **expand the Player model schema in `prisma/schema.prisma` with optional demographic fields (`alias`, `gender`, `age`) and protect private contact fields within server-side select bounds**,
and against **creating separate tables for player details or exposing contact PII publicly**,
to achieve **rich standings visualization, secure PII isolation (ADR-001 boundary alignment), and 100% database type-safety**,
accepting that **Prisma Client generation must be run for both dev and test databases sequentially**.

---

### Context
To make the Road Tennis Tracker authentic, we populated the system with 20 real Barbadian legends. These players have real tournament aliases, ages, and genders, which are key for the leaderboard. Additionally, registering new players requires capturing email and phone number parameters which represent PII, and must be secured via server actions.

### Considered Options
* **Option A**: Inline field expansion in the `Player` model (Chosen).
* **Option B**: Create a separate `PlayerDetails` relation table.
* **Option C**: Maintain unstructured JSON metadata column for demographics.

### Consequences
* **Positive**:
  * Unified single-table queries with optimal performance (no expensive joins needed).
  * Direct field type-safety inside Prisma.
  * Easy projection of safe fields (`alias`, `gender`, `age`) while hiding contact PII.
* **Negative**:
  * Schema change requires resetting test databases and running client regeneration.