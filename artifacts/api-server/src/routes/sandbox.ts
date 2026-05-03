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
} from "../lib/gameEngine";

const router = Router();

// Get or create a sandbox game for a player token.
// POST /sandbox  body: { playerName?: string, token?: string }
router.post("/sandbox", async (req, res) => {
  const { playerName, token } = req.body as { playerName?: string; token?: string };

  // If existing token: look up the player and return their sandbox
  if (token) {
    const [existingPlayer] = await db
      .select()
      .from(playersTable)
      .where(eq(playersTable.token, token))
      .limit(1);

    if (existingPlayer) {
      const [dbGame] = await db
        .select()
        .from(gamesTable)
        .where(eq(gamesTable.id, existingPlayer.gameId))
        .limit(1);

      if (dbGame && dbGame.gameType === "sandbox") {
        const game = activeGames.get(existingPlayer.gameId);
        const host = req.headers.host ?? "localhost";
        const proto = req.headers["x-forwarded-proto"] === "https" ? "wss" : "ws";
        const wsUrl = `${proto}://${host}/api/ws?token=${token}`;

        return res.json({
          player: {
            id: existingPlayer.id,
            name: existingPlayer.name,
            gameId: existingPlayer.gameId,
            connected: game ? game.wsClients.has(existingPlayer.id) : false,
            hasFallback: !!existingPlayer.fallbackCode,
          },
          token,
          wsUrl,
          gameId: existingPlayer.gameId,
          gameState: game ? buildGameStateResponse(game) : null,
        });
      }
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
    const color = "#00ff41";

    // createGame handles both DB insert and in-memory registration
    await createGame({
      id: gameId,
      name: `${playerName.trim()}'s Sandbox`,
      gridWidth: 30,
      gridHeight: 30,
      tickDuration: 150,
      foodCount: 10,
      gameType: "sandbox",
    });

    // Create player in DB
    await db.insert(playersTable).values({
      id: playerId,
      name: playerName.trim(),
      gameId,
      token: newToken,
      color,
      kills: 0,
    });

    // Add snake to game engine
    await addPlayerToGame(gameId, playerId, playerName.trim(), color);

    // Start game immediately
    await startGame(gameId);

    const host = req.headers.host ?? "localhost";
    const proto = req.headers["x-forwarded-proto"] === "https" ? "wss" : "ws";
    const wsUrl = `${proto}://${host}/api/ws?token=${newToken}`;

    const activeGame = activeGames.get(gameId)!;

    return res.status(201).json({
      player: {
        id: playerId,
        name: playerName.trim(),
        gameId,
        connected: false,
        hasFallback: false,
      },
      token: newToken,
      wsUrl,
      gameId,
      gameState: buildGameStateResponse(activeGame),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create sandbox");
    return res.status(500).json({ error: "Failed to create sandbox" });
  }
});

export default router;
