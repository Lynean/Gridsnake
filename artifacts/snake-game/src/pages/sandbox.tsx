import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, FlaskConical, Terminal, Wifi, WifiOff, RefreshCw } from "lucide-react";

const STORAGE_TOKEN_KEY = "sandbox_token";
const STORAGE_NAME_KEY = "sandbox_player_name";

interface SandboxState {
  playerId: string;
  playerName: string;
  gameId: string;
  token: string;
  wsUrl: string;
}

interface SnakeData {
  id: string;
  playerId: string;
  playerName: string;
  head: { x: number; y: number };
  body: { x: number; y: number }[];
  direction: string;
  length: number;
  alive: boolean;
  color: string;
}

interface GameState {
  gameId: string;
  tick: number;
  status: string;
  snakes: SnakeData[];
  foods: { x: number; y: number }[];
  gridWidth: number;
  gridHeight: number;
}

function drawGame(canvas: HTMLCanvasElement, gameState: GameState) {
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

  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, w, h);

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

  gameState.foods.forEach((food) => {
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(food.x * cellW + cellW / 2, food.y * cellH + cellH / 2, Math.min(cellW, cellH) * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  gameState.snakes.forEach((snake) => {
    if (!snake.alive) return;
    snake.body.forEach((seg, i) => {
      const isHead = i === 0;
      ctx.fillStyle = isHead ? snake.color : `${snake.color}CC`;
      ctx.shadowColor = isHead ? snake.color : "transparent";
      ctx.shadowBlur = isHead ? 12 : 0;
      ctx.fillRect(seg.x * cellW + 1, seg.y * cellH + 1, cellW - 2, cellH - 2);
      if (isHead) {
        ctx.shadowBlur = 0;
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
      }
    });
  });
}

function SandboxArena({ sandboxState }: { sandboxState: SandboxState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [tick, setTick] = useState(0);
  const [deathCount, setDeathCount] = useState(0);
  const [snakeAlive, setSnakeAlive] = useState(true);
  const prevAliveRef = useRef(true);

  const connect = useCallback(() => {
    if (wsRef.current) wsRef.current.close();

    const url = sandboxState.wsUrl.replace(/^http/, "ws").replace(/^https/, "wss");
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      setConnected(false);
      setTimeout(connect, 3000);
    };
    ws.onerror = () => ws.close();

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "gameState" || msg.type === "connected") {
          const gs: GameState = msg.gameState ?? msg.gameState;
          if (gs) {
            setGameState(gs);
            setTick(gs.tick);
            const mySnake = gs.snakes.find((s) => s.playerId === sandboxState.playerId);
            if (mySnake) {
              const isAlive = mySnake.alive;
              setSnakeAlive(isAlive);
              if (prevAliveRef.current && !isAlive) {
                setDeathCount((c) => c + 1);
              }
              prevAliveRef.current = isAlive;
            }
          }
        }
        if (msg.type === "tick") {
          setTick(msg.tick);
          const isAlive = msg.snake?.alive ?? true;
          setSnakeAlive(isAlive);
          if (prevAliveRef.current && !isAlive) {
            setDeathCount((c) => c + 1);
          }
          prevAliveRef.current = isAlive;
        }
      } catch { /* ignore parse errors */ }
    };
  }, [sandboxState]);

  useEffect(() => {
    connect();
    return () => wsRef.current?.close();
  }, [connect]);

  useEffect(() => {
    if (canvasRef.current && gameState) {
      drawGame(canvasRef.current, gameState);
    }
  }, [gameState]);

  const mySnake = gameState?.snakes.find((s) => s.playerId === sandboxState.playerId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold uppercase tracking-widest text-primary">
            {sandboxState.playerName}&apos;s Sandbox
          </h2>
          {connected ? (
            <Badge className="bg-primary/20 text-primary border border-primary/40 gap-1 text-[10px] uppercase">
              <Wifi className="w-2.5 h-2.5" /> Live
            </Badge>
          ) : (
            <Badge variant="outline" className="border-muted-foreground/30 text-muted-foreground gap-1 text-[10px] uppercase">
              <WifiOff className="w-2.5 h-2.5" /> Reconnecting…
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground">
          <span>TICK <span className="text-foreground font-bold">{tick}</span></span>
          <span>LENGTH <span className="text-primary font-bold">{mySnake?.length ?? 1}</span></span>
          <span className="flex items-center gap-1">
            <RefreshCw className="w-3 h-3" />
            DEATHS <span className="text-destructive font-bold">{deathCount}</span>
          </span>
          {!snakeAlive && (
            <Badge variant="outline" className="border-destructive/50 text-destructive text-[10px] uppercase animate-pulse">
              Respawning in 1s…
            </Badge>
          )}
        </div>
      </div>

      <div className="border border-primary/20 bg-black rounded overflow-hidden aspect-square w-full max-w-[600px] mx-auto relative">
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ imageRendering: "pixelated" }}
        />
        {!gameState && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <Card className="bg-card border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] uppercase tracking-widest text-muted-foreground">WebSocket Endpoint</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-primary/70 break-all bg-black border border-primary/10 rounded p-2 select-all text-[11px]">
              {sandboxState.wsUrl}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] uppercase tracking-widest text-muted-foreground">Authentication Token</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-primary/70 break-all bg-black border border-primary/10 rounded p-2 select-all text-[11px]">
              {sandboxState.token}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card/50 border-accent/20">
        <CardContent className="pt-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Connect your bot to the endpoint above. The sandbox runs solo — no other snakes, food respawns continuously.
            When your bot dies (wall or self-loop), it automatically <span className="text-accent font-bold">respawns after 1 second</span>.
            Use this to iterate on your bot without affecting the competitive arena.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Sandbox() {
  const [sandboxState, setSandboxState] = useState<SandboxState | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    // Try to restore existing sandbox
    fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.token) {
          setSandboxState({
            playerId: data.player.id,
            playerName: data.player.name,
            gameId: data.gameId,
            token: data.token,
            wsUrl: data.wsUrl,
          });
        } else {
          localStorage.removeItem(STORAGE_TOKEN_KEY);
        }
      })
      .catch(() => localStorage.removeItem(STORAGE_TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async () => {
    if (!playerName.trim()) return;
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName: playerName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create sandbox");

      localStorage.setItem(STORAGE_TOKEN_KEY, data.token);
      localStorage.setItem(STORAGE_NAME_KEY, playerName.trim());
      setSandboxState({
        playerId: data.player.id,
        playerName: data.player.name,
        gameId: data.gameId,
        token: data.token,
        wsUrl: data.wsUrl,
      });
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setCreating(false);
    }
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_NAME_KEY);
    setSandboxState(null);
    setPlayerName("");
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FlaskConical className="w-6 h-6 text-accent" />
          <div>
            <h1 className="text-xl font-bold uppercase tracking-widest text-accent">Simulated Environment</h1>
            <p className="text-xs text-muted-foreground uppercase tracking-widest mt-0.5">
              Private solo sandbox — bot respawns automatically on death
            </p>
          </div>
        </div>
        {sandboxState && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="text-xs border-muted-foreground/30 text-muted-foreground hover:text-destructive hover:border-destructive/50"
          >
            Reset Sandbox
          </Button>
        )}
      </div>

      {sandboxState ? (
        <SandboxArena sandboxState={sandboxState} />
      ) : (
        <Card className="bg-card border-accent/20">
          <CardHeader>
            <CardTitle className="text-accent uppercase tracking-widest text-base">Initialize Sandbox</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Your sandbox is a private 30×30 arena that runs forever. Your bot connects via WebSocket —
              when it dies, it respawns automatically after 1 second. No opponents, just your bot and food.
              A token is saved to your browser so you can come back to the same sandbox.
            </p>
            <div className="space-y-2">
              <Label htmlFor="sbName" className="text-xs uppercase tracking-widest text-muted-foreground">
                Bot / Display Name
              </Label>
              <div className="flex gap-2">
                <Input
                  id="sbName"
                  placeholder="e.g. Alpha_Bot"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
                  className="bg-background border-accent/30 focus-visible:ring-accent font-mono"
                  data-testid="input-sandbox-name"
                />
                <Button
                  onClick={handleCreate}
                  disabled={!playerName.trim() || creating}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold uppercase tracking-widest shrink-0"
                  data-testid="button-create-sandbox"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Terminal className="w-4 h-4" />}
                  {creating ? "Creating…" : "Create"}
                </Button>
              </div>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
