export interface PowerUpData {
  id: string;
  type: "speed" | "shield";
  x: number;
  y: number;
}

export interface PortalData {
  id: string;
  pairId?: string;
  label: number;
  x: number;
  y: number;
}

export interface SnakeDataForCanvas {
  id: string;
  playerId?: string;
  playerName?: string;
  head?: { x: number; y: number };
  body: { x: number; y: number }[];
  direction: string;
  length?: number;
  alive: boolean;
  color: string;
  hasShield?: boolean;
  hasSpeed?: boolean;
}

export interface GameStateForCanvas {
  tick: number;
  status: string;
  snakes: SnakeDataForCanvas[];
  foods: { x: number; y: number }[];
  powerUps?: PowerUpData[];
  portals?: PortalData[];
  fogActive?: boolean;
  gridWidth: number;
  gridHeight: number;
}

export interface DrawGameOptions {
  overlayText?: string;
}

const PORTAL_COLORS = ["#cc44ff", "#ff8800", "#00ffcc", "#ff00bb"];

function seededVal(seed: number): number {
  const x = Math.sin(seed) * 43758.5453;
  return x - Math.floor(x);
}

function drawPortalShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  t: number
): void {
  const spin = t * 2.5;
  const pulse = 0.75 + 0.25 * Math.sin(t * 3);

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12 * pulse;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = color + "99";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, a, a + 0.85);
    ctx.stroke();
  }

  ctx.strokeStyle = color + "55";
  ctx.lineWidth = 1;
  for (let i = 0; i < 2; i++) {
    const a = -spin * 1.5 + i * Math.PI;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.36, a, a + 1.1);
    ctx.stroke();
  }

  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10 * pulse;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawSpeedPowerUp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  pulse: number
): void {
  const s = size * 0.44;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.56);
  grad.addColorStop(0, `rgba(255, 210, 0, ${0.38 * pulse})`);
  grad.addColorStop(1, "rgba(255, 210, 0, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(255, 210, 0, ${0.8 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "#ffd200";
  ctx.shadowBlur = 8 * pulse;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#ffd200";
  ctx.shadowColor = "#ffd200";
  ctx.shadowBlur = 7 * pulse;
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.18, cy - s * 0.44);
  ctx.lineTo(cx - s * 0.16, cy - s * 0.02);
  ctx.lineTo(cx + s * 0.07, cy - s * 0.02);
  ctx.lineTo(cx - s * 0.18, cy + s * 0.44);
  ctx.lineTo(cx + s * 0.16, cy + s * 0.02);
  ctx.lineTo(cx - s * 0.07, cy + s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawShieldPowerUp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  pulse: number
): void {
  const s = size * 0.44;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.56);
  grad.addColorStop(0, `rgba(0, 200, 255, ${0.38 * pulse})`);
  grad.addColorStop(1, "rgba(0, 200, 255, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(0, 200, 255, ${0.8 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "#00c8ff";
  ctx.shadowBlur = 8 * pulse;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#00c8ff";
  ctx.shadowColor = "#00c8ff";
  ctx.shadowBlur = 7 * pulse;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.44);
  ctx.lineTo(cx + s * 0.36, cy - s * 0.24);
  ctx.lineTo(cx + s * 0.36, cy + s * 0.08);
  ctx.quadraticCurveTo(cx + s * 0.36, cy + s * 0.44, cx, cy + s * 0.48);
  ctx.quadraticCurveTo(cx - s * 0.36, cy + s * 0.44, cx - s * 0.36, cy + s * 0.08);
  ctx.lineTo(cx - s * 0.36, cy - s * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawFogOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tick: number
): void {
  ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
  ctx.fillRect(0, 0, w, h);

  const noiseSeed = Math.floor(tick / 2);
  ctx.fillStyle = "rgba(80, 200, 255, 0.05)";
  for (let i = 0; i < 90; i++) {
    const px = seededVal(noiseSeed * 131.7 + i * 76.3) * w;
    const py = seededVal(noiseSeed * 987.6 + i * 543.2) * h;
    const pr = 1 + seededVal(noiseSeed * 321 + i * 97) * 2.5;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(0, 220, 180, 0.78)";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.shadowColor = "#00dcb4";
  ctx.shadowBlur = 6;
  ctx.fillText("▒ INTERFERENCE ACTIVE ▒", 8, 8);
  ctx.shadowBlur = 0;
}

export function drawGame(
  canvas: HTMLCanvasElement,
  gameState: GameStateForCanvas,
  options?: DrawGameOptions
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect) return;
  const size = Math.min(rect.width, rect.height || rect.width);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.scale(dpr, dpr);

  const w = size;
  const h = size;
  const cellW = w / gameState.gridWidth;
  const cellH = h / gameState.gridHeight;
  const t = Date.now() / 1000;

  // Background
  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, w, h);

  // Grid
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let x = 0; x <= gameState.gridWidth; x++) {
    ctx.moveTo(x * cellW, 0);
    ctx.lineTo(x * cellW, h);
  }
  for (let y = 0; y <= gameState.gridHeight; y++) {
    ctx.moveTo(0, y * cellH);
    ctx.lineTo(w, y * cellH);
  }
  ctx.stroke();

  // Food
  gameState.foods.forEach((food) => {
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(
      food.x * cellW + cellW / 2,
      food.y * cellH + cellH / 2,
      Math.min(cellW, cellH) * 0.32,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // Portals
  (gameState.portals ?? []).forEach((portal) => {
    const cx = portal.x * cellW + cellW / 2;
    const cy = portal.y * cellH + cellH / 2;
    const r = Math.min(cellW, cellH) * 0.44;
    const color = PORTAL_COLORS[(portal.label - 1) % PORTAL_COLORS.length];
    drawPortalShape(ctx, cx, cy, r, color, t);

    ctx.fillStyle = color + "cc";
    ctx.font = `bold ${Math.max(6, Math.min(cellH * 0.28, 11))}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
    ctx.fillText(`P${portal.label}`, cx, portal.y * cellH + 2);
    ctx.shadowBlur = 0;
  });

  // Power-ups
  (gameState.powerUps ?? []).forEach((pu) => {
    const cx = pu.x * cellW + cellW / 2;
    const cy = pu.y * cellH + cellH / 2;
    const s = Math.min(cellW, cellH);
    const pulse = 0.72 + 0.28 * Math.sin(t * 4 + pu.x * 0.7 + pu.y * 0.5);
    if (pu.type === "speed") {
      drawSpeedPowerUp(ctx, cx, cy, s, pulse);
    } else {
      drawShieldPowerUp(ctx, cx, cy, s, pulse);
    }
  });

  // Snakes
  gameState.snakes.forEach((snake) => {
    if (!snake.alive) return;
    const hasSpeed = !!snake.hasSpeed;
    const hasShield = !!snake.hasShield;

    snake.body.forEach((seg, i) => {
      const isHead = i === 0;
      const x = seg.x * cellW + 1;
      const y = seg.y * cellH + 1;
      const sw = cellW - 2;
      const sh = cellH - 2;

      if (hasSpeed) {
        ctx.fillStyle = isHead ? "#ffdd00" : snake.color;
        ctx.shadowColor = "#ffdd00";
        ctx.shadowBlur = isHead ? 18 : 5;
      } else if (hasShield && isHead) {
        ctx.fillStyle = "#00ddff";
        ctx.shadowColor = "#00ddff";
        ctx.shadowBlur = 18;
      } else {
        ctx.fillStyle = isHead ? snake.color : `${snake.color}CC`;
        ctx.shadowColor = isHead ? snake.color : "transparent";
        ctx.shadowBlur = isHead ? 12 : 0;
      }

      ctx.fillRect(x, y, sw, sh);
      ctx.shadowBlur = 0;

      if (isHead) {
        // Eyes
        ctx.fillStyle = "#000";
        const eyeR = Math.max(1.5, Math.min(cellW, cellH) * 0.14);
        ctx.beginPath();
        if (snake.direction === "up" || snake.direction === "down") {
          ctx.arc(seg.x * cellW + cellW * 0.3, seg.y * cellH + cellH / 2, eyeR, 0, Math.PI * 2);
          ctx.arc(seg.x * cellW + cellW * 0.7, seg.y * cellH + cellH / 2, eyeR, 0, Math.PI * 2);
        } else {
          ctx.arc(seg.x * cellW + cellW / 2, seg.y * cellH + cellH * 0.3, eyeR, 0, Math.PI * 2);
          ctx.arc(seg.x * cellW + cellW / 2, seg.y * cellH + cellH * 0.7, eyeR, 0, Math.PI * 2);
        }
        ctx.fill();

        // Shield hexagon aura
        if (hasShield) {
          const shieldPulse = 0.5 + 0.5 * Math.sin(t * 5);
          ctx.strokeStyle = `rgba(0, 221, 255, ${shieldPulse})`;
          ctx.lineWidth = 2;
          ctx.shadowColor = "#00ddff";
          ctx.shadowBlur = 10;
          const hx = seg.x * cellW + cellW / 2;
          const hy = seg.y * cellH + cellH / 2;
          const hr = Math.min(cellW, cellH) * 0.56;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3 - Math.PI / 6;
            if (k === 0) ctx.moveTo(hx + hr * Math.cos(a), hy + hr * Math.sin(a));
            else ctx.lineTo(hx + hr * Math.cos(a), hy + hr * Math.sin(a));
          }
          ctx.closePath();
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
    });
  });

  // Fog overlay (drawn above snakes/items, below HUD)
  if (gameState.fogActive) {
    drawFogOverlay(ctx, w, h, gameState.tick);
  }

  // Lobby / Finished overlay
  if (options?.overlayText) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#00ffff";
    ctx.font = "bold 26px 'Space Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#00ffff";
    ctx.shadowBlur = 12;
    ctx.fillText(options.overlayText, w / 2, h / 2);
    ctx.shadowBlur = 0;
  }
}
