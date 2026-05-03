import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { Server } from "http";
import { db, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  activeGames,
  type ActiveGame,
  buildPlayerTick,
  buildGameStateResponse,
  submitMove,
  setBroadcastFn,
  type Move,
} from "./gameEngine";
import { logger } from "./logger";

interface ExtendedWs extends WebSocket {
  playerId?: string;
  gameId?: string;
  isAlive?: boolean;
}

export function setupWebSocketServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  // Heartbeat to detect stale connections
  const heartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      const ws = client as ExtendedWs;
      if (ws.isAlive === false) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on("close", () => {
    clearInterval(heartbeat);
  });

  // Handle HTTP upgrade to WebSocket
  server.on("upgrade", async (request: IncomingMessage, socket, head) => {
    const url = new URL(request.url ?? "", `http://${request.headers.host}`);

    if (!url.pathname.startsWith("/api/ws")) {
      socket.destroy();
      return;
    }

    const token = url.searchParams.get("token");
    if (!token) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    // Look up player by token
    const [player] = await db
      .select()
      .from(playersTable)
      .where(eq(playersTable.token, token))
      .limit(1);

    if (!player) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const game = activeGames.get(player.gameId);
    if (!game) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      const extWs = ws as ExtendedWs;
      extWs.playerId = player.id;
      extWs.gameId = player.gameId;
      extWs.isAlive = true;

      // Register this WS client in the game
      game.wsClients.set(player.id, extWs);

      // Update player connected state
      db.update(playersTable)
        .set({})
        .where(eq(playersTable.id, player.id))
        .catch(() => {});

      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", (rawWs) => {
    const ws = rawWs as ExtendedWs;
    ws.isAlive = true;

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    const game = ws.gameId ? activeGames.get(ws.gameId) : undefined;
    const playerId = ws.playerId;

    if (!game || !playerId) {
      ws.close(1011, "Internal error");
      return;
    }

    // Send welcome with current game state
    sendJson(ws, {
      type: "connected",
      playerId,
      gameId: game.id,
      gameState: buildGameStateResponse(game),
    });

    // If game is running, send the player's current tick state
    if (game.status === "running") {
      const snake = Array.from(game.snakes.values()).find(
        (s) => s.playerId === playerId
      );
      if (snake) {
        sendJson(ws, buildPlayerTick(game, snake));
      }
    }

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString()) as { type: string; move?: string };
        if (msg.type === "move" && msg.move) {
          const move = msg.move as Move;
          if (move === "left" || move === "right" || move === "keep") {
            submitMove(game.id, playerId, move);
          }
        }
      } catch {
        // ignore parse errors
      }
    });

    ws.on("close", () => {
      if (game && playerId) {
        game.wsClients.delete(playerId);
      }
    });

    ws.on("error", (err) => {
      logger.error({ err, playerId }, "WebSocket error");
    });
  });

  // Register broadcast function in game engine
  setBroadcastFn((game: ActiveGame) => {
    broadcastToGame(game);
  });

  return wss;
}

function sendJson(ws: WebSocket, data: unknown): void {
  try {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  } catch {
    // ignore
  }
}

// Broadcast game state to all connected WebSocket clients for a game
export function broadcastToGame(game: ActiveGame): void {
  const gameStateMsg = {
    type: "gameState",
    gameState: buildGameStateResponse(game),
  };

  for (const [pid, rawWs] of game.wsClients.entries()) {
    const ws = rawWs as ExtendedWs;
    if (ws.readyState !== WebSocket.OPEN) {
      game.wsClients.delete(pid);
      continue;
    }

    // Send overall game state to all
    sendJson(ws, gameStateMsg);

    // Send personalized tick data with view map to this player
    if (game.status === "running") {
      const snake = Array.from(game.snakes.values()).find(
        (s) => s.playerId === pid
      );
      if (snake && snake.alive) {
        sendJson(ws, buildPlayerTick(game, snake));
      }
    }
  }

  // Also broadcast to spectator connections (no playerId, stored separately)
  broadcastToSpectators(game, gameStateMsg);
}

// Spectator connections (browser viewers without player token)
const spectatorClients = new Map<string, Set<WebSocket>>();

export function registerSpectator(gameId: string, ws: WebSocket): void {
  if (!spectatorClients.has(gameId)) {
    spectatorClients.set(gameId, new Set());
  }
  spectatorClients.get(gameId)!.add(ws);

  ws.on("close", () => {
    spectatorClients.get(gameId)?.delete(ws);
  });
}

function broadcastToSpectators(game: ActiveGame, msg: unknown): void {
  const clients = spectatorClients.get(game.id);
  if (!clients) return;
  for (const ws of clients) {
    if (ws.readyState !== WebSocket.OPEN) {
      clients.delete(ws);
      continue;
    }
    sendJson(ws, msg);
  }
}

// Upgrade endpoint for spectators (no token required)
export function setupSpectatorUpgrade(server: Server, wss: WebSocketServer): void {
  server.on("upgrade", (request: IncomingMessage, socket, head) => {
    const url = new URL(request.url ?? "", `http://${request.headers.host}`);
    if (url.pathname.startsWith("/api/spectate/")) {
      const gameId = url.pathname.split("/api/spectate/")[1];
      if (!gameId || !activeGames.has(gameId)) {
        socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        const game = activeGames.get(gameId)!;
        registerSpectator(gameId, ws);
        sendJson(ws, {
          type: "connected",
          gameId,
          role: "spectator",
          gameState: buildGameStateResponse(game),
        });
      });
    }
  });
}
