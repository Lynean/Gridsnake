import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { db, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  JoinGameBody,
  GetPlayerParams,
  SetFallbackCodeParams,
  SetFallbackCodeBody,
} from "@workspace/api-zod";
import {
  activeGames,
  addPlayerToGame,
  getColorForPlayer,
} from "../lib/gameEngine";

const router = Router();

// Join a game
router.post("/players/join", async (req, res) => {
  const parsed = JoinGameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { gameId, playerName } = parsed.data;

  const game = activeGames.get(gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }
  if (game.status === "finished") {
    res.status(400).json({ error: "Game has already finished" });
    return;
  }
  // Lobby games: anyone can join. Running arena games: join and spawn on WS connect.
  if (game.status !== "lobby" && !(game.status === "running" && game.gameType === "arena")) {
    res.status(400).json({ error: "Game is not accepting players" });
    return;
  }

  try {
    const token = uuidv4();
    const playerId = uuidv4();
    const playerIndex = game.snakes.size;
    const color = getColorForPlayer(playerIndex);

    await db.insert(playersTable).values({
      id: playerId,
      name: playerName,
      gameId,
      token,
      color,
      kills: 0,
    });

    const host = req.headers.host ?? "localhost";
    const proto = req.headers["x-forwarded-proto"] === "https" ? "wss" : "ws";
    const wsUrl = `${proto}://${host}/api/ws?token=${token}`;

    // For lobby games, pre-spawn snake now. For running arena, spawn on WS connect.
    let snakeId = "";
    if (game.status === "lobby") {
      const snake = await addPlayerToGame(gameId, playerId, playerName, color);
      if (!snake) {
        res.status(500).json({ error: "Failed to add player to game" });
        return;
      }
      snakeId = snake.id;
    }

    res.json({
      player: {
        id: playerId,
        name: playerName,
        gameId,
        snakeId,
        connected: false,
        hasFallback: false,
      },
      token,
      wsUrl,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to join game");
    res.status(500).json({ error: "Failed to join game" });
  }
});

// Get player info
router.get("/players/:playerId", async (req, res) => {
  const parsed = GetPlayerParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid player ID" });
    return;
  }

  const [player] = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, parsed.data.playerId))
    .limit(1);

  if (!player) {
    res.status(404).json({ error: "Player not found" });
    return;
  }

  const game = activeGames.get(player.gameId);
  const snake = game
    ? Array.from(game.snakes.values()).find((s) => s.playerId === player.id)
    : undefined;

  res.json({
    id: player.id,
    name: player.name,
    gameId: player.gameId,
    snakeId: snake?.id ?? "",
    connected: game ? game.wsClients.has(player.id) : false,
    hasFallback: !!player.fallbackCode,
  });
});

// Set fallback Python code
router.put("/players/:playerId/fallback", async (req, res) => {
  const paramsParsed = SetFallbackCodeParams.safeParse(req.params);
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid player ID" });
    return;
  }

  const bodyParsed = SetFallbackCodeBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const { playerId } = paramsParsed.data;
  const { code, token } = bodyParsed.data;

  // Verify token
  const [player] = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, playerId))
    .limit(1);

  if (!player || player.token !== token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  // Basic safety check: no imports of dangerous modules
  const forbidden = ["subprocess", "os.system", "__import__", "exec(", "eval(", "open("];
  for (const keyword of forbidden) {
    if (code.includes(keyword)) {
      res.status(400).json({ error: `Forbidden keyword in code: ${keyword}` });
      return;
    }
  }

  try {
    await db
      .update(playersTable)
      .set({ fallbackCode: code })
      .where(eq(playersTable.id, playerId));

    // Update in-memory fallback
    const game = activeGames.get(player.gameId);
    if (game) {
      game.fallbackCodes.set(playerId, code);
    }

    res.json({
      id: player.id,
      name: player.name,
      gameId: player.gameId,
      snakeId:
        game
          ? (Array.from(game.snakes.values()).find((s) => s.playerId === player.id)?.id ?? "")
          : "",
      connected: game ? game.wsClients.has(player.id) : false,
      hasFallback: true,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to set fallback code");
    res.status(500).json({ error: "Failed to set fallback code" });
  }
});

export default router;
