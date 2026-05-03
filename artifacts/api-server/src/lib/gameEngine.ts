import { v4 as uuidv4 } from "uuid";
import { db, gamesTable, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import { spawnSync } from "child_process";

export type Direction = "up" | "down" | "left" | "right";
export type Move = "left" | "right" | "keep";
export type GameStatus = "lobby" | "running" | "finished";
export type GameType = "arena" | "sandbox";

export interface Coord {
  x: number;
  y: number;
}

export interface SnakeState {
  id: string;
  playerId: string;
  playerName: string;
  body: Coord[]; // index 0 is head
  direction: Direction;
  alive: boolean;
  color: string;
  kills: number;
  growBuffer: number;
}

export interface ActiveGame {
  id: string;
  name: string;
  status: GameStatus;
  gameType: GameType;
  gridWidth: number;
  gridHeight: number;
  tickDuration: number;
  foodCount: number;
  currentTick: number;
  snakes: Map<string, SnakeState>;
  foods: Set<string>;
  pendingMoves: Map<string, Move | null>;
  fallbackCodes: Map<string, string>;
  tickTimer: NodeJS.Timeout | null;
  wsClients: Map<string, unknown>;
  respawnTimers: Map<string, NodeJS.Timeout>;
}

export const activeGames = new Map<string, ActiveGame>();

const SNAKE_COLORS = [
  "#00ff41",
  "#ff6b35",
  "#4ecdc4",
  "#ffe66d",
  "#a8e6cf",
  "#ff8b94",
  "#c7b299",
  "#b5ead7",
  "#ffdac1",
  "#e2f0cb",
  "#c8a2c8",
  "#fdffb6",
];

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function parseCoord(key: string): Coord {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

function turnLeft(dir: Direction): Direction {
  const map: Record<Direction, Direction> = {
    up: "left",
    left: "down",
    down: "right",
    right: "up",
  };
  return map[dir];
}

function turnRight(dir: Direction): Direction {
  const map: Record<Direction, Direction> = {
    up: "right",
    right: "down",
    down: "left",
    left: "up",
  };
  return map[dir];
}

function applyMove(dir: Direction, move: Move | null): Direction {
  if (!move || move === "keep") return dir;
  if (move === "left") return turnLeft(dir);
  return turnRight(dir);
}

function moveHead(head: Coord, dir: Direction): Coord {
  switch (dir) {
    case "up":
      return { x: head.x, y: head.y - 1 };
    case "down":
      return { x: head.x, y: head.y + 1 };
    case "left":
      return { x: head.x - 1, y: head.y };
    case "right":
      return { x: head.x + 1, y: head.y };
  }
}

function isOutOfBounds(c: Coord, w: number, h: number): boolean {
  return c.x < 0 || c.x >= w || c.y < 0 || c.y >= h;
}

function spawnFood(game: ActiveGame): void {
  const occupied = new Set<string>();
  for (const food of game.foods) occupied.add(food);
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    for (const seg of snake.body) occupied.add(coordKey(seg.x, seg.y));
  }
  let attempts = 0;
  while (attempts < 500) {
    const x = Math.floor(Math.random() * game.gridWidth);
    const y = Math.floor(Math.random() * game.gridHeight);
    const key = coordKey(x, y);
    if (!occupied.has(key)) {
      game.foods.add(key);
      return;
    }
    attempts++;
  }
}

function spawnSnake(game: ActiveGame, playerId: string, playerName: string, color: string): SnakeState {
  const occupied = new Set<string>();
  for (const food of game.foods) occupied.add(food);
  for (const snake of game.snakes.values()) {
    for (const seg of snake.body) occupied.add(coordKey(seg.x, seg.y));
  }

  const dirs: Direction[] = ["up", "down", "left", "right"];
  const dir = dirs[Math.floor(Math.random() * dirs.length)];

  let attempts = 0;
  while (attempts < 500) {
    const x = 2 + Math.floor(Math.random() * (game.gridWidth - 4));
    const y = 2 + Math.floor(Math.random() * (game.gridHeight - 4));
    const head: Coord = { x, y };
    if (!occupied.has(coordKey(x, y))) {
      const snake: SnakeState = {
        id: uuidv4(),
        playerId,
        playerName,
        body: [head],
        direction: dir,
        alive: true,
        color,
        kills: 0,
        growBuffer: 2,
      };
      return snake;
    }
    attempts++;
  }

  const snake: SnakeState = {
    id: uuidv4(),
    playerId,
    playerName,
    body: [{ x: Math.floor(game.gridWidth / 2), y: Math.floor(game.gridHeight / 2) }],
    direction: dir,
    alive: true,
    color,
    kills: 0,
    growBuffer: 2,
  };
  return snake;
}

export function computeViewMap(game: ActiveGame, snake: SnakeState): number[][] {
  const radius = 3 + Math.floor(snake.body.length / 2);
  const size = 2 * radius + 1;
  const head = snake.body[0];

  const map: number[][] = Array.from({ length: size }, () => new Array(size).fill(0));

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const gx = head.x + (col - radius);
      const gy = head.y + (row - radius);
      if (gx < 0 || gx >= game.gridWidth || gy < 0 || gy >= game.gridHeight) {
        map[row][col] = 1;
      }
    }
  }

  for (const foodKey of game.foods) {
    const f = parseCoord(foodKey);
    const col = f.x - head.x + radius;
    const row = f.y - head.y + radius;
    if (col >= 0 && col < size && row >= 0 && row < size) {
      map[row][col] = 6;
    }
  }

  for (const other of game.snakes.values()) {
    if (!other.alive || other.id === snake.id) continue;
    for (let i = 0; i < other.body.length; i++) {
      const seg = other.body[i];
      const col = seg.x - head.x + radius;
      const row = seg.y - head.y + radius;
      if (col >= 0 && col < size && row >= 0 && row < size) {
        map[row][col] = i === 0 ? 4 : 5;
      }
    }
  }

  for (let i = 1; i < snake.body.length; i++) {
    const seg = snake.body[i];
    const col = seg.x - head.x + radius;
    const row = seg.y - head.y + radius;
    if (col >= 0 && col < size && row >= 0 && row < size) {
      map[row][col] = 3;
    }
  }

  map[radius][radius] = 2;

  return map;
}

export function buildPlayerTick(game: ActiveGame, snake: SnakeState) {
  return {
    type: "tick" as const,
    tick: game.currentTick,
    snake: {
      id: snake.id,
      head: snake.body[0],
      body: snake.body,
      direction: snake.direction,
      length: snake.body.length,
      alive: snake.alive,
      kills: snake.kills,
    },
    foods: Array.from(game.foods).map(parseCoord),
    viewMap: computeViewMap(game, snake),
    gridWidth: game.gridWidth,
    gridHeight: game.gridHeight,
  };
}

export function buildGameStateResponse(game: ActiveGame) {
  return {
    gameId: game.id,
    tick: game.currentTick,
    status: game.status,
    gameType: game.gameType,
    snakes: Array.from(game.snakes.values()).map((s) => ({
      id: s.id,
      playerId: s.playerId,
      playerName: s.playerName,
      head: s.body[0] ?? { x: 0, y: 0 },
      body: s.body,
      direction: s.direction,
      length: s.body.length,
      alive: s.alive,
      color: s.color,
    })),
    foods: Array.from(game.foods).map(parseCoord),
    gridWidth: game.gridWidth,
    gridHeight: game.gridHeight,
  };
}

export function buildRankings(game: ActiveGame) {
  const entries = Array.from(game.snakes.values())
    .map((s) => ({
      playerId: s.playerId,
      playerName: s.playerName,
      snakeLength: s.body.length,
      alive: s.alive,
      kills: s.kills,
    }))
    .sort((a, b) => b.snakeLength - a.snakeLength || (b.alive ? 1 : -1) - (a.alive ? 1 : -1));

  return entries.map((e, i) => ({ rank: i + 1, ...e }));
}

function runPythonFallback(code: string, tickData: unknown, timeoutMs: number): Move | null {
  try {
    const input = JSON.stringify(tickData);
    const result = spawnSync("python3", ["-c", code], {
      input,
      encoding: "utf8",
      timeout: timeoutMs,
    });
    const output = (result.stdout ?? "").trim().toLowerCase();
    if (output === "left" || output === "right" || output === "keep") {
      return output as Move;
    }
    return null;
  } catch {
    return null;
  }
}

export let broadcastGameState: ((game: ActiveGame) => void) | null = null;
export function setBroadcastFn(fn: (game: ActiveGame) => void) {
  broadcastGameState = fn;
}

// Respawn a dead snake in a sandbox game after 1 second
function scheduleSandboxRespawn(game: ActiveGame, snake: SnakeState): void {
  // Cancel any existing respawn timer for this player
  const existing = game.respawnTimers.get(snake.playerId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    game.respawnTimers.delete(snake.playerId);
    if (game.status !== "running") return;

    // Remove old dead snake entry
    game.snakes.delete(snake.id);

    // Spawn a fresh snake for the same player
    const newSnake = spawnSnake(game, snake.playerId, snake.playerName, snake.color);
    newSnake.kills = snake.kills; // preserve kill count
    game.snakes.set(newSnake.id, newSnake);

    logger.info({ gameId: game.id, playerId: snake.playerId }, "Sandbox snake respawned");
    if (broadcastGameState) broadcastGameState(game);
  }, 1000);

  game.respawnTimers.set(snake.playerId, timer);
}

async function tick(game: ActiveGame) {
  if (game.status !== "running") return;

  game.currentTick++;

  if (game.currentTick % 10 === 0) {
    db.update(gamesTable)
      .set({ currentTick: game.currentTick })
      .where(eq(gamesTable.id, game.id))
      .catch(() => {});
  }

  const newDirections = new Map<string, Direction>();
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    let move = game.pendingMoves.get(snake.playerId) ?? null;

    if (move === null) {
      const fallback = game.fallbackCodes.get(snake.playerId);
      if (fallback) {
        const tickData = buildPlayerTick(game, snake);
        move = runPythonFallback(fallback, tickData, Math.floor(game.tickDuration * 0.8));
      }
    }

    const newDir = applyMove(snake.direction, move);
    newDirections.set(snake.id, newDir);
  }

  game.pendingMoves.clear();

  const newHeads = new Map<string, Coord>();
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    const dir = newDirections.get(snake.id) ?? snake.direction;
    snake.direction = dir;
    newHeads.set(snake.id, moveHead(snake.body[0], dir));
  }

  const bodyMap = new Map<string, { snakeId: string; bodyIndex: number }>();
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    for (let i = 0; i < snake.body.length; i++) {
      const key = coordKey(snake.body[i].x, snake.body[i].y);
      bodyMap.set(key, { snakeId: snake.id, bodyIndex: i });
    }
  }

  const killedSnakes = new Set<string>();

  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    const newHead = newHeads.get(snake.id)!;

    if (isOutOfBounds(newHead, game.gridWidth, game.gridHeight)) {
      killedSnakes.add(snake.id);
      continue;
    }

    const selfIndex = snake.body.findIndex(
      (seg) => seg.x === newHead.x && seg.y === newHead.y
    );
    if (selfIndex !== -1) {
      snake.body = [newHead, ...snake.body.slice(0, selfIndex + 1)];
      snake.growBuffer = 0;
      continue;
    }

    let headCollision = false;
    for (const other of game.snakes.values()) {
      if (!other.alive || other.id === snake.id) continue;
      const otherHead = newHeads.get(other.id)!;
      if (otherHead && otherHead.x === newHead.x && otherHead.y === newHead.y) {
        killedSnakes.add(snake.id);
        killedSnakes.add(other.id);
        headCollision = true;
        break;
      }
    }
    if (headCollision) continue;

    const bodyHit = bodyMap.get(coordKey(newHead.x, newHead.y));
    if (bodyHit && bodyHit.snakeId !== snake.id) {
      const victimSnake = game.snakes.get(bodyHit.snakeId);
      if (victimSnake && victimSnake.alive) {
        const cutIndex = bodyHit.bodyIndex;
        const cutSegments = victimSnake.body.slice(cutIndex);
        victimSnake.body = victimSnake.body.slice(0, cutIndex);
        victimSnake.growBuffer = Math.max(0, victimSnake.growBuffer - cutSegments.length);

        snake.kills++;
        snake.growBuffer += cutSegments.length;

        if (victimSnake.body.length === 0) {
          killedSnakes.add(victimSnake.id);
        }
      }
    }

    if (!killedSnakes.has(snake.id)) {
      snake.body = [newHead, ...snake.body];

      const foodKey = coordKey(newHead.x, newHead.y);
      if (game.foods.has(foodKey)) {
        game.foods.delete(foodKey);
        snake.growBuffer++;
        spawnFood(game);
      }

      if (snake.growBuffer > 0) {
        snake.growBuffer--;
      } else {
        snake.body.pop();
      }
    }
  }

  // Apply kills
  for (const snakeId of killedSnakes) {
    const s = game.snakes.get(snakeId);
    if (!s) continue;
    s.alive = false;

    // In sandbox mode: schedule auto-respawn instead of ending the game
    if (game.gameType === "sandbox") {
      scheduleSandboxRespawn(game, s);
    }
  }

  // Arena mode: end game when 0 or 1 snakes remain alive
  if (game.gameType === "arena") {
    const aliveSnakes = Array.from(game.snakes.values()).filter((s) => s.alive);
    if (game.snakes.size > 1 && aliveSnakes.length <= 1) {
      await endGame(game);
      return;
    }
  }

  if (broadcastGameState) broadcastGameState(game);
}

export async function createGame(data: {
  id: string;
  name: string;
  gridWidth: number;
  gridHeight: number;
  tickDuration: number;
  foodCount: number;
  gameType?: GameType;
}): Promise<void> {
  const gameType: GameType = data.gameType ?? "arena";
  await db.insert(gamesTable).values({
    id: data.id,
    name: data.name,
    status: "lobby",
    gameType,
    gridWidth: data.gridWidth,
    gridHeight: data.gridHeight,
    tickDuration: data.tickDuration,
    foodCount: data.foodCount,
    currentTick: 0,
  });

  const game: ActiveGame = {
    id: data.id,
    name: data.name,
    status: "lobby",
    gameType,
    gridWidth: data.gridWidth,
    gridHeight: data.gridHeight,
    tickDuration: data.tickDuration,
    foodCount: data.foodCount,
    currentTick: 0,
    snakes: new Map(),
    foods: new Set(),
    pendingMoves: new Map(),
    fallbackCodes: new Map(),
    tickTimer: null,
    wsClients: new Map(),
    respawnTimers: new Map(),
  };

  activeGames.set(game.id, game);
}

export async function addPlayerToGame(
  gameId: string,
  playerId: string,
  playerName: string,
  color: string
): Promise<SnakeState | null> {
  const game = activeGames.get(gameId);
  if (!game) return null;

  const snake = spawnSnake(game, playerId, playerName, color);
  game.snakes.set(snake.id, snake);
  return snake;
}

export function getColorForPlayer(index: number): string {
  return SNAKE_COLORS[index % SNAKE_COLORS.length];
}

export async function startGame(gameId: string): Promise<boolean> {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "lobby") return false;

  for (let i = 0; i < game.foodCount; i++) {
    spawnFood(game);
  }

  game.status = "running";
  await db.update(gamesTable).set({ status: "running" }).where(eq(gamesTable.id, gameId));

  game.tickTimer = setInterval(async () => {
    await tick(game).catch((err) => {
      logger.error({ err }, "Tick error");
    });
  }, game.tickDuration);

  logger.info({ gameId, gameType: game.gameType }, "Game started");
  return true;
}

export async function endGame(game: ActiveGame): Promise<void> {
  game.status = "finished";
  if (game.tickTimer) {
    clearInterval(game.tickTimer);
    game.tickTimer = null;
  }

  // Clear any pending respawn timers
  for (const timer of game.respawnTimers.values()) clearTimeout(timer);
  game.respawnTimers.clear();

  await db
    .update(gamesTable)
    .set({ status: "finished", currentTick: game.currentTick })
    .where(eq(gamesTable.id, game.id))
    .catch(() => {});

  for (const snake of game.snakes.values()) {
    await db
      .update(playersTable)
      .set({ kills: snake.kills })
      .where(eq(playersTable.id, snake.playerId))
      .catch(() => {});
  }

  if (broadcastGameState) broadcastGameState(game);
  logger.info({ gameId: game.id }, "Game ended");
}

export function submitMove(gameId: string, playerId: string, move: Move): void {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "running") return;
  game.pendingMoves.set(playerId, move);
}

export async function loadGamesFromDb(): Promise<void> {
  const games = await db.select().from(gamesTable);
  const players = await db.select().from(playersTable);

  for (const g of games) {
    const gameType: GameType = (g.gameType as GameType) ?? "arena";

    if (g.status === "finished") {
      const game: ActiveGame = {
        id: g.id,
        name: g.name,
        status: "finished" as GameStatus,
        gameType,
        gridWidth: g.gridWidth,
        gridHeight: g.gridHeight,
        tickDuration: g.tickDuration,
        foodCount: g.foodCount,
        currentTick: g.currentTick,
        snakes: new Map(),
        foods: new Set(),
        pendingMoves: new Map(),
        fallbackCodes: new Map(),
        tickTimer: null,
        wsClients: new Map(),
        respawnTimers: new Map(),
      };
      activeGames.set(g.id, game);
    } else if (g.status === "lobby" || g.status === "running") {
      // Running games that were interrupted come back as lobby (arena) or running (sandbox)
      const resumeAsSandboxRunning = gameType === "sandbox" && g.status === "running";
      const status: GameStatus = resumeAsSandboxRunning ? "lobby" : (g.status as GameStatus);

      const game: ActiveGame = {
        id: g.id,
        name: g.name,
        status,
        gameType,
        gridWidth: g.gridWidth,
        gridHeight: g.gridHeight,
        tickDuration: g.tickDuration,
        foodCount: g.foodCount,
        currentTick: 0,
        snakes: new Map(),
        foods: new Set(),
        pendingMoves: new Map(),
        fallbackCodes: new Map(),
        tickTimer: null,
        wsClients: new Map(),
        respawnTimers: new Map(),
      };

      const gamePlayers = players.filter((p) => p.gameId === g.id);
      for (let i = 0; i < gamePlayers.length; i++) {
        const p = gamePlayers[i];
        const snake = spawnSnake(game, p.id, p.name, p.color);
        game.snakes.set(snake.id, snake);
        if (p.fallbackCode) {
          game.fallbackCodes.set(p.id, p.fallbackCode);
        }
      }

      activeGames.set(g.id, game);

      // Auto-start sandbox games
      if (gameType === "sandbox") {
        startGame(g.id).catch(() => {});
      }
    }
  }
}
