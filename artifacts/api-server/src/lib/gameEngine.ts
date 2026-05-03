import { v4 as uuidv4 } from "uuid";
import { db, gamesTable, playersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import { spawnSync } from "child_process";

export type Direction = "up" | "down" | "left" | "right";
export type Move = "left" | "right" | "keep";
export type GameStatus = "lobby" | "running" | "finished";
export type GameType = "arena" | "sandbox";
export type PowerUpType = "speed" | "shield";

export interface Coord {
  x: number;
  y: number;
}

export interface PowerUp {
  id: string;
  type: PowerUpType;
  x: number;
  y: number;
  expiresAtTick: number;
}

export interface Portal {
  id: string;
  pairId: string;
  label: number;
  x: number;
  y: number;
  expiresAtTick: number;
}

export interface SnakeState {
  id: string;
  playerId: string;
  playerName: string;
  body: Coord[];
  direction: Direction;
  alive: boolean;
  color: string;
  kills: number;
  growBuffer: number;
  speedBoostUntil: number;
  hasShield: boolean;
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
  powerUps: Map<string, PowerUp>;
  portals: Map<string, Portal>;
  fogActive: boolean;
  fogEndsAtTick: number;
  pendingMoves: Map<string, Move | null>;
  fallbackCodes: Map<string, string>;
  tickTimer: NodeJS.Timeout | null;
  wsClients: Map<string, unknown>;
  respawnTimers: Map<string, NodeJS.Timeout>;
  startedAt: number | null;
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

function getOccupiedCells(game: ActiveGame, extras?: Set<string>): Set<string> {
  const occupied = new Set<string>();
  for (const food of game.foods) occupied.add(food);
  for (const pu of game.powerUps.values()) occupied.add(coordKey(pu.x, pu.y));
  for (const portal of game.portals.values()) occupied.add(coordKey(portal.x, portal.y));
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    for (const seg of snake.body) occupied.add(coordKey(seg.x, seg.y));
  }
  if (extras) for (const key of extras) occupied.add(key);
  return occupied;
}

function getEmptyCell(game: ActiveGame, extras?: Set<string>): Coord | null {
  const occupied = getOccupiedCells(game, extras);
  let attempts = 0;
  while (attempts < 500) {
    const x = Math.floor(Math.random() * game.gridWidth);
    const y = Math.floor(Math.random() * game.gridHeight);
    if (!occupied.has(coordKey(x, y))) return { x, y };
    attempts++;
  }
  return null;
}

function spawnFood(game: ActiveGame): void {
  const occupied = getOccupiedCells(game);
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
  const occupied = getOccupiedCells(game);
  const dirs: Direction[] = ["up", "down", "left", "right"];
  const dir = dirs[Math.floor(Math.random() * dirs.length)];

  let attempts = 0;
  while (attempts < 500) {
    const x = 2 + Math.floor(Math.random() * (game.gridWidth - 4));
    const y = 2 + Math.floor(Math.random() * (game.gridHeight - 4));
    if (!occupied.has(coordKey(x, y))) {
      return {
        id: uuidv4(),
        playerId,
        playerName,
        body: [{ x, y }],
        direction: dir,
        alive: true,
        color,
        kills: 0,
        growBuffer: 2,
        speedBoostUntil: 0,
        hasShield: false,
      };
    }
    attempts++;
  }

  return {
    id: uuidv4(),
    playerId,
    playerName,
    body: [{ x: Math.floor(game.gridWidth / 2), y: Math.floor(game.gridHeight / 2) }],
    direction: dir,
    alive: true,
    color,
    kills: 0,
    growBuffer: 2,
    speedBoostUntil: 0,
    hasShield: false,
  };
}

function spawnPowerUp(game: ActiveGame): void {
  if (game.powerUps.size >= 3) return;
  const type: PowerUpType = Math.random() < 0.5 ? "speed" : "shield";
  const cell = getEmptyCell(game);
  if (!cell) return;
  const id = uuidv4();
  game.powerUps.set(id, { id, type, x: cell.x, y: cell.y, expiresAtTick: game.currentTick + 90 });
}

function spawnPortalPair(game: ActiveGame): void {
  if (game.portals.size >= 4) return;

  const usedLabels = new Set(Array.from(game.portals.values()).map((p) => p.label));
  const label = usedLabels.has(1) ? 2 : 1;

  const cell1 = getEmptyCell(game);
  if (!cell1) return;

  let cell2: Coord | null = null;
  for (let attempt = 0; attempt < 15; attempt++) {
    const c = getEmptyCell(game, new Set([coordKey(cell1.x, cell1.y)]));
    if (c && Math.abs(c.x - cell1.x) + Math.abs(c.y - cell1.y) >= 8) {
      cell2 = c;
      break;
    }
  }
  if (!cell2) return;

  const id1 = uuidv4();
  const id2 = uuidv4();
  const expiresAtTick = game.currentTick + 130;

  game.portals.set(id1, { id: id1, pairId: id2, label, x: cell1.x, y: cell1.y, expiresAtTick });
  game.portals.set(id2, { id: id2, pairId: id1, label, x: cell2.x, y: cell2.y, expiresAtTick });
}

function applyPortalTeleport(head: Coord, game: ActiveGame): Coord {
  for (const portal of game.portals.values()) {
    if (portal.x === head.x && portal.y === head.y) {
      const exitPortal = game.portals.get(portal.pairId);
      if (exitPortal) return { x: exitPortal.x, y: exitPortal.y };
      break;
    }
  }
  return head;
}

function collectPowerUp(snake: SnakeState, head: Coord, game: ActiveGame): void {
  for (const [puId, pu] of game.powerUps.entries()) {
    if (pu.x === head.x && pu.y === head.y) {
      game.powerUps.delete(puId);
      if (pu.type === "speed") {
        snake.speedBoostUntil = game.currentTick + 20;
      } else {
        snake.hasShield = true;
      }
      return;
    }
  }
}

function applyShieldBlock(snake: SnakeState): void {
  snake.hasShield = false;
  snake.speedBoostUntil = 0;
  snake.body = snake.body.slice(0, Math.max(1, Math.floor(snake.body.length / 2)));
  snake.growBuffer = 0;
}

export function computeViewMap(game: ActiveGame, snake: SnakeState): number[][] {
  const baseRadius = 3 + Math.floor(snake.body.length / 2);
  const radius = game.fogActive ? Math.min(baseRadius, 3) : baseRadius;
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

  for (const pu of game.powerUps.values()) {
    const col = pu.x - head.x + radius;
    const row = pu.y - head.y + radius;
    if (col >= 0 && col < size && row >= 0 && row < size) {
      map[row][col] = pu.type === "speed" ? 7 : 8;
    }
  }

  for (const portal of game.portals.values()) {
    const col = portal.x - head.x + radius;
    const row = portal.y - head.y + radius;
    if (col >= 0 && col < size && row >= 0 && row < size) {
      map[row][col] = 9;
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
      hasShield: snake.hasShield,
      speedBoostUntil: snake.speedBoostUntil,
    },
    foods: Array.from(game.foods).map(parseCoord),
    powerUps: Array.from(game.powerUps.values()).map((p) => ({
      id: p.id,
      type: p.type,
      x: p.x,
      y: p.y,
    })),
    portals: Array.from(game.portals.values()).map((p) => ({
      id: p.id,
      pairId: p.pairId,
      label: p.label,
      x: p.x,
      y: p.y,
    })),
    fogActive: game.fogActive,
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
      kills: s.kills,
      hasShield: s.hasShield,
      hasSpeed: s.speedBoostUntil > game.currentTick,
    })),
    foods: Array.from(game.foods).map(parseCoord),
    powerUps: Array.from(game.powerUps.values()).map((p) => ({
      id: p.id,
      type: p.type,
      x: p.x,
      y: p.y,
    })),
    portals: Array.from(game.portals.values()).map((p) => ({
      id: p.id,
      pairId: p.pairId,
      label: p.label,
      x: p.x,
      y: p.y,
    })),
    fogActive: game.fogActive,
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

function scheduleSandboxRespawn(game: ActiveGame, snake: SnakeState): void {
  const existing = game.respawnTimers.get(snake.playerId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    game.respawnTimers.delete(snake.playerId);
    if (game.status !== "running") return;

    game.snakes.delete(snake.id);

    const newSnake = spawnSnake(game, snake.playerId, snake.playerName, snake.color);
    newSnake.kills = snake.kills;
    game.snakes.set(newSnake.id, newSnake);

    logger.info({ gameId: game.id, playerId: snake.playerId }, "Sandbox snake respawned");
    if (broadcastGameState) broadcastGameState(game);
  }, 1000);

  game.respawnTimers.set(snake.playerId, timer);
}

function scheduleArenaRespawn(game: ActiveGame, snake: SnakeState): void {
  const existing = game.respawnTimers.get(snake.playerId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    game.respawnTimers.delete(snake.playerId);
    if (game.status !== "running") return;
    if (!game.wsClients.has(snake.playerId)) return; // only if still connected

    game.snakes.delete(snake.id);
    const newSnake = spawnSnake(game, snake.playerId, snake.playerName, snake.color);
    newSnake.kills = snake.kills;
    game.snakes.set(newSnake.id, newSnake);

    logger.info({ gameId: game.id, playerId: snake.playerId }, "Arena snake respawned");
    if (broadcastGameState) broadcastGameState(game);
  }, 5 * 60 * 1000); // 5 minutes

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

  // — Expire timed effects —
  for (const [id, pu] of game.powerUps.entries()) {
    if (game.currentTick >= pu.expiresAtTick) game.powerUps.delete(id);
  }
  for (const [id, portal] of game.portals.entries()) {
    if (game.currentTick >= portal.expiresAtTick) game.portals.delete(id);
  }
  if (game.fogActive && game.currentTick >= game.fogEndsAtTick) {
    game.fogActive = false;
  }

  // — Random event spawning —
  if (game.powerUps.size < 3 && Math.random() < 0.022) spawnPowerUp(game);
  if (game.portals.size === 0 && Math.random() < 0.009) spawnPortalPair(game);
  if (!game.fogActive && Math.random() < 0.004) {
    game.fogActive = true;
    game.fogEndsAtTick = game.currentTick + 28;
  }

  // — Compute new directions from pending moves / fallback —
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

  // — Compute new head positions with portal teleportation —
  const newHeads = new Map<string, Coord>();
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    const dir = newDirections.get(snake.id) ?? snake.direction;
    snake.direction = dir;
    const rawHead = moveHead(snake.body[0], dir);
    newHeads.set(snake.id, applyPortalTeleport(rawHead, game));
  }

  // — Build body map from current positions —
  const bodyMap = new Map<string, { snakeId: string; bodyIndex: number }>();
  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    for (let i = 0; i < snake.body.length; i++) {
      const key = coordKey(snake.body[i].x, snake.body[i].y);
      bodyMap.set(key, { snakeId: snake.id, bodyIndex: i });
    }
  }

  // — Resolve movement & collisions —
  const killedSnakes = new Set<string>();

  for (const snake of game.snakes.values()) {
    if (!snake.alive) continue;
    const newHead = newHeads.get(snake.id)!;

    // Out-of-bounds
    if (isOutOfBounds(newHead, game.gridWidth, game.gridHeight)) {
      if (snake.hasShield) {
        applyShieldBlock(snake);
      } else {
        killedSnakes.add(snake.id);
      }
      continue;
    }

    // Self-loop: cut tail back to collision point
    const selfIndex = snake.body.findIndex(
      (seg) => seg.x === newHead.x && seg.y === newHead.y
    );
    if (selfIndex !== -1) {
      snake.body = [newHead, ...snake.body.slice(0, selfIndex + 1)];
      snake.growBuffer = 0;
      continue;
    }

    // Head-on collision with another snake
    let headCollision = false;
    for (const other of game.snakes.values()) {
      if (!other.alive || other.id === snake.id) continue;
      const otherHead = newHeads.get(other.id)!;
      if (otherHead && otherHead.x === newHead.x && otherHead.y === newHead.y) {
        if (snake.hasShield) {
          applyShieldBlock(snake);
        } else {
          killedSnakes.add(snake.id);
        }
        if (!killedSnakes.has(other.id) && !other.hasShield) {
          killedSnakes.add(other.id);
        } else if (other.hasShield && !killedSnakes.has(other.id)) {
          applyShieldBlock(other);
        }
        headCollision = true;
        break;
      }
    }
    if (headCollision) continue;

    // Body hit: steal segments from victim
    const bodyHit = bodyMap.get(coordKey(newHead.x, newHead.y));
    if (bodyHit && bodyHit.snakeId !== snake.id) {
      const victim = game.snakes.get(bodyHit.snakeId);
      if (victim && victim.alive) {
        const cutIndex = bodyHit.bodyIndex;
        const cutSegments = victim.body.slice(cutIndex);
        victim.body = victim.body.slice(0, cutIndex);
        victim.growBuffer = Math.max(0, victim.growBuffer - cutSegments.length);
        snake.kills++;
        snake.growBuffer += cutSegments.length;

        if (victim.body.length === 0) {
          if (victim.hasShield) {
            victim.hasShield = false;
            victim.speedBoostUntil = 0;
            const victimHead = newHeads.get(victim.id);
            const safeHead =
              victimHead && !isOutOfBounds(victimHead, game.gridWidth, game.gridHeight)
                ? victimHead
                : { x: Math.floor(game.gridWidth / 2), y: Math.floor(game.gridHeight / 2) };
            victim.body = [safeHead];
            victim.growBuffer = 3;
            if (snake.kills > 0) snake.kills--;
          } else {
            killedSnakes.add(victim.id);
          }
        }
      }
    }

    // Normal movement
    if (!killedSnakes.has(snake.id)) {
      snake.body = [newHead, ...snake.body];

      // Food
      const foodKey = coordKey(newHead.x, newHead.y);
      if (game.foods.has(foodKey)) {
        game.foods.delete(foodKey);
        snake.growBuffer++;
        spawnFood(game);
      }

      // Power-up
      collectPowerUp(snake, newHead, game);

      // Tail
      if (snake.growBuffer > 0) {
        snake.growBuffer--;
      } else {
        snake.body.pop();
      }
    }
  }

  // — Apply kills —
  for (const snakeId of killedSnakes) {
    const s = game.snakes.get(snakeId);
    if (!s) continue;
    s.alive = false;
    s.speedBoostUntil = 0;
    s.hasShield = false;
    if (game.gameType === "sandbox") {
      scheduleSandboxRespawn(game, s);
    } else if (game.gameType === "arena") {
      scheduleArenaRespawn(game, s);
    }
  }

  // — Speed-boost bonus step: boosted snakes move one extra cell —
  for (const snake of game.snakes.values()) {
    if (!snake.alive || snake.speedBoostUntil <= game.currentTick) continue;

    const rawBonus = moveHead(snake.body[0], snake.direction);
    const bonusHead = applyPortalTeleport(rawBonus, game);

    if (isOutOfBounds(bonusHead, game.gridWidth, game.gridHeight)) {
      if (snake.hasShield) {
        applyShieldBlock(snake);
      } else {
        snake.alive = false;
        snake.speedBoostUntil = 0;
        if (game.gameType === "sandbox") {
        scheduleSandboxRespawn(game, snake);
      } else if (game.gameType === "arena") {
        scheduleArenaRespawn(game, snake);
      }
      }
      continue;
    }

    snake.body = [bonusHead, ...snake.body];

    const foodKey = coordKey(bonusHead.x, bonusHead.y);
    if (game.foods.has(foodKey)) {
      game.foods.delete(foodKey);
      snake.growBuffer++;
      spawnFood(game);
    }

    collectPowerUp(snake, bonusHead, game);

    if (snake.growBuffer > 0) {
      snake.growBuffer--;
    } else {
      snake.body.pop();
    }
  }

  // — Arena: end game after 30 minutes —
  if (game.gameType === "arena" && game.startedAt !== null) {
    if (Date.now() - game.startedAt >= 30 * 60 * 1000) {
      await endGame(game);
      return;
    }
  }

  if (broadcastGameState) broadcastGameState(game);
}

function makeEmptyGame(
  data: {
    id: string;
    name: string;
    status: GameStatus;
    gameType: GameType;
    gridWidth: number;
    gridHeight: number;
    tickDuration: number;
    foodCount: number;
    currentTick: number;
  }
): ActiveGame {
  return {
    ...data,
    snakes: new Map(),
    foods: new Set(),
    powerUps: new Map(),
    portals: new Map(),
    fogActive: false,
    fogEndsAtTick: 0,
    pendingMoves: new Map(),
    fallbackCodes: new Map(),
    tickTimer: null,
    wsClients: new Map(),
    respawnTimers: new Map(),
    startedAt: null,
  };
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

  const game = makeEmptyGame({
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

export function spawnArenaPlayer(
  gameId: string,
  playerId: string,
  playerName: string,
  color: string,
  prevKills = 0
): SnakeState | null {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "running") return null;

  const timer = game.respawnTimers.get(playerId);
  if (timer) { clearTimeout(timer); game.respawnTimers.delete(playerId); }

  for (const [id, s] of game.snakes.entries()) {
    if (s.playerId === playerId) { game.snakes.delete(id); break; }
  }

  const snake = spawnSnake(game, playerId, playerName, color);
  snake.kills = prevKills;
  game.snakes.set(snake.id, snake);
  logger.info({ gameId, playerId }, "Arena player spawned on connect");
  return snake;
}

export function removeArenaPlayer(gameId: string, playerId: string): void {
  const game = activeGames.get(gameId);
  if (!game) return;

  const timer = game.respawnTimers.get(playerId);
  if (timer) { clearTimeout(timer); game.respawnTimers.delete(playerId); }

  for (const [id, s] of game.snakes.entries()) {
    if (s.playerId === playerId) { game.snakes.delete(id); break; }
  }
}

export async function startGame(gameId: string): Promise<boolean> {
  const game = activeGames.get(gameId);
  if (!game || game.status !== "lobby") return false;

  for (let i = 0; i < game.foodCount; i++) {
    spawnFood(game);
  }

  game.status = "running";
  game.startedAt = Date.now();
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
      const game = makeEmptyGame({
        id: g.id,
        name: g.name,
        status: "finished",
        gameType,
        gridWidth: g.gridWidth,
        gridHeight: g.gridHeight,
        tickDuration: g.tickDuration,
        foodCount: g.foodCount,
        currentTick: g.currentTick,
      });
      activeGames.set(g.id, game);
    } else if (g.status === "lobby" || g.status === "running") {
      const resumeAsRunning =
        (gameType === "sandbox" || gameType === "arena") && g.status === "running";
      const status: GameStatus = resumeAsRunning ? "lobby" : (g.status as GameStatus);

      const game = makeEmptyGame({
        id: g.id,
        name: g.name,
        status,
        gameType,
        gridWidth: g.gridWidth,
        gridHeight: g.gridHeight,
        tickDuration: g.tickDuration,
        foodCount: g.foodCount,
        currentTick: 0,
      });

      const gamePlayers = players.filter((p) => p.gameId === g.id);
      for (const p of gamePlayers) {
        const snake = spawnSnake(game, p.id, p.name, p.color);
        game.snakes.set(snake.id, snake);
        if (p.fallbackCode) {
          game.fallbackCodes.set(p.id, p.fallbackCode);
        }
      }

      activeGames.set(g.id, game);

      if (gameType === "sandbox" || (gameType === "arena" && g.status === "running")) {
        startGame(g.id).catch(() => {});
      }
    }
  }
}
