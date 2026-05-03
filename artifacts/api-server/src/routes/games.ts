import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { db, gamesTable, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  CreateGameBody,
  GetGameParams,
  GetGameStateParams,
  GetGameRankingsParams,
  StartGameParams,
} from "@workspace/api-zod";
import {
  activeGames,
  createGame,
  startGame,
  buildGameStateResponse,
  buildRankings,
  type ActiveGame,
} from "../lib/gameEngine";

const router = Router();

// List all arena games (excludes sandbox games)
router.get("/games", async (req, res) => {
  try {
    const games = await db.select().from(gamesTable).orderBy(gamesTable.createdAt);
    const result = games
      .filter((g) => (g.gameType ?? "arena") === "arena")
      .map((g) => {
        const active = activeGames.get(g.id);
        return {
          id: g.id,
          name: g.name,
          status: g.status,
          playerCount: active ? active.snakes.size : 0,
          gridWidth: g.gridWidth,
          gridHeight: g.gridHeight,
          tickDuration: g.tickDuration,
        };
      });
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to list games");
    res.status(500).json({ error: "Failed to list games" });
  }
});

// Create a game
router.post("/games", async (req, res) => {
  const parsed = CreateGameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const body = parsed.data;

  try {
    const id = uuidv4();
    await createGame({
      id,
      name: body.name,
      gridWidth: body.gridWidth ?? 40,
      gridHeight: body.gridHeight ?? 40,
      tickDuration: body.tickDuration ?? 300,
      foodCount: body.foodCount ?? 10,
    });

    // Arena games start immediately — no lobby phase
    await startGame(id);

    const game = activeGames.get(id)!;
    res.status(201).json({
      id: game.id,
      name: game.name,
      status: game.status,
      gridWidth: game.gridWidth,
      gridHeight: game.gridHeight,
      tickDuration: game.tickDuration,
      currentTick: game.currentTick,
      foodCount: game.foodCount,
      playerCount: 0,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create game");
    res.status(500).json({ error: "Failed to create game" });
  }
});

// Get game info
router.get("/games/:gameId", async (req, res) => {
  const parsed = GetGameParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid game ID" });
    return;
  }

  const game = activeGames.get(parsed.data.gameId);
  if (!game) {
    const [dbGame] = await db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.id, parsed.data.gameId))
      .limit(1);
    if (!dbGame) {
      res.status(404).json({ error: "Game not found" });
      return;
    }
    res.json({
      id: dbGame.id,
      name: dbGame.name,
      status: dbGame.status,
      gridWidth: dbGame.gridWidth,
      gridHeight: dbGame.gridHeight,
      tickDuration: dbGame.tickDuration,
      currentTick: dbGame.currentTick,
      foodCount: dbGame.foodCount,
      playerCount: 0,
    });
    return;
  }

  res.json({
    id: game.id,
    name: game.name,
    status: game.status,
    gridWidth: game.gridWidth,
    gridHeight: game.gridHeight,
    tickDuration: game.tickDuration,
    currentTick: game.currentTick,
    foodCount: game.foodCount,
    playerCount: game.snakes.size,
  });
});

// Start a game
router.post("/games/:gameId/start", async (req, res) => {
  const parsed = StartGameParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid game ID" });
    return;
  }

  const game = activeGames.get(parsed.data.gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }

  if (game.status !== "lobby") {
    res.status(400).json({ error: `Game is already ${game.status}` });
    return;
  }

  const ok = await startGame(game.id);
  if (!ok) {
    res.status(400).json({ error: "Failed to start game" });
    return;
  }

  res.json({
    id: game.id,
    name: game.name,
    status: game.status,
    gridWidth: game.gridWidth,
    gridHeight: game.gridHeight,
    tickDuration: game.tickDuration,
    currentTick: game.currentTick,
    foodCount: game.foodCount,
    playerCount: game.snakes.size,
  });
});

// Get game state
router.get("/games/:gameId/state", async (req, res) => {
  const parsed = GetGameStateParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid game ID" });
    return;
  }

  const game = activeGames.get(parsed.data.gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }

  res.json(buildGameStateResponse(game));
});

// Get rankings
router.get("/games/:gameId/rankings", async (req, res) => {
  const parsed = GetGameRankingsParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid game ID" });
    return;
  }

  const game = activeGames.get(parsed.data.gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }

  res.json(buildRankings(game));
});

// Global leaderboard across all active games
router.get("/leaderboard", async (req, res) => {
  try {
    const allGames = Array.from(activeGames.values());

    const format = (g: ActiveGame) => ({
      gameId: g.id,
      gameName: g.name,
      status: g.status,
      tick: g.currentTick,
      snakeCount: g.snakes.size,
      entries: buildRankings(g),
    });

    const arena = allGames
      .filter((g) => g.gameType === "arena")
      .sort((a, b) => {
        if (a.status === "running" && b.status !== "running") return -1;
        if (b.status === "running" && a.status !== "running") return 1;
        return b.currentTick - a.currentTick;
      })
      .map(format);

    const sandbox = allGames
      .filter((g) => g.gameType === "sandbox" && g.snakes.size > 0)
      .sort((a, b) => b.currentTick - a.currentTick)
      .slice(0, 20)
      .map(format);

    res.json({ arena, sandbox });
  } catch (err) {
    req.log.error({ err }, "Failed to get leaderboard");
    res.status(500).json({ error: "Failed to get leaderboard" });
  }
});

export default router;
