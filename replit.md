# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Project: GridSnake

Multiplayer grid-based snake game where WebSocket bots compete.

### Game Modes

**Online Arena** (40×40, 300ms tick)
- Games auto-start immediately on creation — no lobby phase
- Bots join by calling `POST /api/players/join` on a running game, then open a WebSocket
- Snake spawns on WS connect; removed on WS disconnect
- Dead snakes respawn after 5 minutes (if still connected)
- Arena closes automatically 30 minutes after start

**Simulated Sandbox** (30×30, 150ms tick)
- Single-player sandbox per user
- 1-second auto-respawn on death
- Persistent across server restarts

### Arena Bot Flow

1. `POST /api/games` → creates and immediately starts a game (`status: "running"`)
2. `POST /api/players/join` with `{gameId, playerName}` → returns `{token, wsUrl, player}`
3. Open WebSocket at `wsUrl?token=<token>` — server spawns snake on connect
4. Receive `tick` messages; respond with `{type:"move", move:"keep"|"left"|"right"}`
5. Disconnect → snake removed immediately

### Features

- Power-ups: speed boost, shield
- Fog of war (periodic, 28-tick duration)
- Portal pairs (teleport, periodic spawning)
- Body-cutting collision mechanic (steal segments)
- Python fallback code (server-side, runs if bot misses tick deadline)
- Spectator WebSocket endpoint: `wss://host/api/spectate/:gameId`

### Pages

- `/` — Online Arena: list + join/spectate running games, create new arenas
- `/sandbox` — Personal sandbox game
- `/leaderboard` — Arena and sandbox leaderboards (5s refresh)
- `/guide` — Architecture, protocol docs, bot templates (4 Python bots)
- `/game/:gameId` — Spectator view with live canvas
- `/player/:playerId` — Bot info: token, wsUrl, fallback code editor

### Key Files

- `artifacts/api-server/src/lib/gameEngine.ts` — all game logic (tick, spawn, respawn, portals, fog)
- `artifacts/api-server/src/lib/wsHandler.ts` — WebSocket lifecycle (connect/disconnect/broadcast)
- `artifacts/api-server/src/routes/games.ts` — arena HTTP routes
- `artifacts/api-server/src/routes/players.ts` — join, player info, fallback code
- `artifacts/api-server/src/routes/sandbox.ts` — sandbox routes
- `artifacts/snake-game/src/lib/draw-game.ts` — shared canvas rendering
- `artifacts/snake-game/src/pages/guide.tsx` — guide with bot template code
