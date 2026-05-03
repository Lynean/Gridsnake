import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { db, gamesTable, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  activeGames,
  createGame,
  addPlayerToGame,
  startGame,
  buildGameStateResponse,
  getColorForPlayer,
} from "../lib/gameEngine";

const router = Router();

function buildWsBase(req: import("express").Request) {
  const host = req.headers.host ?? "localhost";
  const proto = req.headers["x-forwarded-proto"] === "https" ? "wss" : "ws";
  return { host, proto };
}

// GET /sandbox/:gameId — return all snakes in a sandbox (used on page restore)
router.get("/sandbox/:gameId", async (req, res) => {
  const { gameId } = req.params;

  const [dbGame] = await db
    .select()
    .from(gamesTable)
    .where(eq(gamesTable.id, gameId))
    .limit(1);

  if (!dbGame || dbGame.gameType !== "sandbox") {
    return res.status(404).json({ error: "Sandbox not found" });
  }

  const players = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.gameId, gameId));

  const { host, proto } = buildWsBase(req);
  const game = activeGames.get(gameId);

  const snakes = players.map((p) => ({
    playerId: p.id,
    name: p.name,
    token: p.token,
    color: p.color ?? "#00ff41",
    wsUrl: `${proto}://${host}/api/ws?token=${p.token}`,
    connected: game ? game.wsClients.has(p.id) : false,
    hasFallback: !!p.fallbackCode,
  }));

  return res.json({
    gameId,
    gameName: dbGame.name,
    snakes,
    spectateWsUrl: `${proto}://${host}/api/spectate/${gameId}`,
    gameState: game ? buildGameStateResponse(game) : null,
  });
});

// POST /sandbox/:gameId/snake — add a new snake to an existing sandbox
router.post("/sandbox/:gameId/snake", async (req, res) => {
  const { gameId } = req.params;
  const { playerName } = req.body as { playerName?: string };

  if (!playerName || typeof playerName !== "string" || !playerName.trim()) {
    return res.status(400).json({ error: "playerName is required" });
  }

  const [dbGame] = await db
    .select()
    .from(gamesTable)
    .where(eq(gamesTable.id, gameId))
    .limit(1);

  if (!dbGame || dbGame.gameType !== "sandbox") {
    return res.status(404).json({ error: "Sandbox not found" });
  }

  const existingPlayers = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.gameId, gameId));

  const color = getColorForPlayer(existingPlayers.length);
  const playerId = uuidv4();
  const newToken = uuidv4();

  try {
    await db.insert(playersTable).values({
      id: playerId,
      name: playerName.trim(),
      gameId,
      token: newToken,
      color,
      kills: 0,
    });

    await addPlayerToGame(gameId, playerId, playerName.trim(), color);

    const { host, proto } = buildWsBase(req);
    const wsUrl = `${proto}://${host}/api/ws?token=${newToken}`;

    return res.status(201).json({
      playerId,
      name: playerName.trim(),
      token: newToken,
      color,
      wsUrl,
      connected: false,
      hasFallback: false,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to add snake to sandbox");
    return res.status(500).json({ error: "Failed to add snake" });
  }
});

// POST /sandbox — create a new sandbox with the first snake
router.post("/sandbox", async (req, res) => {
  const { playerName, gameId: restoreId } = req.body as {
    playerName?: string;
    gameId?: string;
  };

  // Restore by gameId
  if (restoreId) {
    const [dbGame] = await db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.id, restoreId))
      .limit(1);

    if (dbGame && dbGame.gameType === "sandbox") {
      const players = await db
        .select()
        .from(playersTable)
        .where(eq(playersTable.gameId, restoreId));

      const { host, proto } = buildWsBase(req);
      const game = activeGames.get(restoreId);

      const snakes = players.map((p) => ({
        playerId: p.id,
        name: p.name,
        token: p.token,
        color: p.color ?? "#00ff41",
        wsUrl: `${proto}://${host}/api/ws?token=${p.token}`,
        connected: game ? game.wsClients.has(p.id) : false,
        hasFallback: !!p.fallbackCode,
      }));

      return res.json({
        gameId: restoreId,
        gameName: dbGame.name,
        snakes,
        spectateWsUrl: `${proto}://${host}/api/spectate/${restoreId}`,
        gameState: game ? buildGameStateResponse(game) : null,
      });
    }
  }

  // Need a player name to create new sandbox
  if (!playerName || typeof playerName !== "string" || !playerName.trim()) {
    return res.status(400).json({ error: "playerName is required" });
  }

  try {
    const gameId = uuidv4();
    const playerId = uuidv4();
    const newToken = uuidv4();
    const color = getColorForPlayer(0);

    await createGame({
      id: gameId,
      name: `${playerName.trim()}'s Sandbox`,
      gridWidth: 30,
      gridHeight: 30,
      tickDuration: 150,
      foodCount: 10,
      gameType: "sandbox",
    });

    await db.insert(playersTable).values({
      id: playerId,
      name: playerName.trim(),
      gameId,
      token: newToken,
      color,
      kills: 0,
    });

    await addPlayerToGame(gameId, playerId, playerName.trim(), color);
    await startGame(gameId);

    const { host, proto } = buildWsBase(req);
    const activeGame = activeGames.get(gameId)!;

    return res.status(201).json({
      gameId,
      gameName: `${playerName.trim()}'s Sandbox`,
      snakes: [
        {
          playerId,
          name: playerName.trim(),
          token: newToken,
          color,
          wsUrl: `${proto}://${host}/api/ws?token=${newToken}`,
          connected: false,
          hasFallback: false,
        },
      ],
      spectateWsUrl: `${proto}://${host}/api/spectate/${gameId}`,
      gameState: buildGameStateResponse(activeGame),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create sandbox");
    return res.status(500).json({ error: "Failed to create sandbox" });
  }
});

export default router;
