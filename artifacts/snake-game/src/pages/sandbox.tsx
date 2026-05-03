import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  FlaskConical,
  Terminal,
  Wifi,
  WifiOff,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Trash2,
} from "lucide-react";

const STORAGE_GAME_KEY = "sandbox_gameId";

interface SnakeEntry {
  playerId: string;
  name: string;
  token: string;
  color: string;
  wsUrl: string;
  connected: boolean;
  hasFallback: boolean;
}

interface SandboxSession {
  gameId: string;
  gameName: string;
  snakes: SnakeEntry[];
  spectateWsUrl: string;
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
    ctx.arc(
      food.x * cellW + cellW / 2,
      food.y * cellH + cellH / 2,
      Math.min(cellW, cellH) * 0.35,
      0,
      Math.PI * 2
    );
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

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button
      onClick={copy}
      className="ml-1 shrink-0 text-muted-foreground hover:text-primary transition-colors"
      title="Copy"
    >
      {copied ? <Check className="w-3 h-3 text-primary" /> : <Copy className="w-3 h-3" />}
    </button>
  );
}

function SnakeCard({
  snake,
  deaths,
  alive,
  length,
}: {
  snake: SnakeEntry;
  deaths: number;
  alive: boolean;
  length: number;
}) {
  return (
    <Card className="bg-card border-primary/20">
      <CardContent className="pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ background: snake.color, boxShadow: `0 0 6px ${snake.color}` }}
            />
            <span className="font-bold font-mono text-sm uppercase tracking-widest">
              {snake.name}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
            <span>LEN <span className="text-primary font-bold">{length}</span></span>
            <span className="flex items-center gap-0.5">
              <RefreshCw className="w-2.5 h-2.5" />
              <span className="text-destructive font-bold">{deaths}</span>
            </span>
            {!alive && (
              <Badge
                variant="outline"
                className="border-destructive/50 text-destructive text-[9px] uppercase animate-pulse px-1"
              >
                Respawning…
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">WS Endpoint</p>
          <div className="flex items-center gap-1 bg-black border border-primary/10 rounded px-2 py-1.5">
            <span className="font-mono text-primary/70 break-all text-[11px] flex-1 select-all">
              {snake.wsUrl}
            </span>
            <CopyButton value={snake.wsUrl} />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Token</p>
          <div className="flex items-center gap-1 bg-black border border-primary/10 rounded px-2 py-1.5">
            <span className="font-mono text-primary/70 break-all text-[11px] flex-1 select-all">
              {snake.token}
            </span>
            <CopyButton value={snake.token} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SandboxArena({
  session,
  onSnakeAdded,
}: {
  session: SandboxSession;
  onSnakeAdded: (snake: SnakeEntry) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [tick, setTick] = useState(0);
  const deathsRef = useRef<Record<string, number>>({});
  const prevAliveRef = useRef<Record<string, boolean>>({});
  const [deaths, setDeaths] = useState<Record<string, number>>({});
  const [addingSnake, setAddingSnake] = useState(false);
  const [newSnakeName, setNewSnakeName] = useState("");
  const [addError, setAddError] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const connect = useCallback(() => {
    if (wsRef.current) wsRef.current.close();

    // Build WS URL from the browser's own location so it routes through
    // Replit's proxy correctly — the server-returned URL may be localhost
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/api/spectate/${session.gameId}`;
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
        const msg = JSON.parse(event.data as string);
        const gs: GameState | undefined = msg.gameState;
        if (gs) {
          setGameState(gs);
          setTick(gs.tick);

          gs.snakes.forEach((s) => {
            const wasAlive = prevAliveRef.current[s.playerId] ?? true;
            if (wasAlive && !s.alive) {
              deathsRef.current[s.playerId] = (deathsRef.current[s.playerId] ?? 0) + 1;
              setDeaths({ ...deathsRef.current });
            }
            prevAliveRef.current[s.playerId] = s.alive;
          });
        }
      } catch { /* ignore */ }
    };
  }, [session.spectateWsUrl]);

  useEffect(() => {
    connect();
    return () => wsRef.current?.close();
  }, [connect]);

  useEffect(() => {
    if (canvasRef.current && gameState) {
      drawGame(canvasRef.current, gameState);
    }
  }, [gameState]);

  const handleAddSnake = async () => {
    if (!newSnakeName.trim()) return;
    setSubmitting(true);
    setAddError("");
    try {
      const res = await fetch(`/api/sandbox/${session.gameId}/snake`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName: newSnakeName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to add snake");
      onSnakeAdded(data as SnakeEntry);
      setNewSnakeName("");
      setShowAddForm(false);
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold uppercase tracking-widest text-accent">
            {session.gameName}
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
        <span className="text-xs font-mono text-muted-foreground">
          TICK <span className="text-foreground font-bold">{tick}</span>
        </span>
      </div>

      {/* Canvas */}
      <div className="border border-accent/20 bg-black rounded overflow-hidden aspect-square w-full max-w-[560px] mx-auto relative">
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ imageRendering: "pixelated" }}
        />
        {!gameState && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80">
            <Loader2 className="w-8 h-8 animate-spin text-accent" />
          </div>
        )}
      </div>

      {/* Snake list */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] uppercase tracking-widest text-muted-foreground font-mono">
            Snakes ({session.snakes.length})
          </h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => { setShowAddForm((v) => !v); setAddError(""); }}
            className="text-[11px] border-accent/40 text-accent hover:bg-accent/10 uppercase tracking-widest h-7 px-3 gap-1.5"
          >
            <Plus className="w-3 h-3" />
            Add Snake
          </Button>
        </div>

        {showAddForm && (
          <Card className="bg-card border-accent/30">
            <CardContent className="pt-4 space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="e.g. Beta_Bot"
                  value={newSnakeName}
                  onChange={(e) => setNewSnakeName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleAddSnake(); }}
                  className="bg-background border-accent/30 focus-visible:ring-accent font-mono text-sm h-8"
                  autoFocus
                />
                <Button
                  onClick={handleAddSnake}
                  disabled={!newSnakeName.trim() || submitting}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold uppercase tracking-widest shrink-0 h-8 px-3 text-xs gap-1.5"
                >
                  {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                  {submitting ? "Adding…" : "Add"}
                </Button>
              </div>
              {addError && <p className="text-xs text-destructive">{addError}</p>}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-3">
          {session.snakes.map((snake) => {
            const liveSnake = gameState?.snakes.find((s) => s.playerId === snake.playerId);
            return (
              <SnakeCard
                key={snake.playerId}
                snake={snake}
                deaths={deaths[snake.playerId] ?? 0}
                alive={liveSnake?.alive ?? true}
                length={liveSnake?.length ?? 1}
              />
            );
          })}
        </div>
      </div>

      <Card className="bg-card/50 border-accent/20">
        <CardContent className="pt-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Each snake has its own <span className="text-accent font-bold">token and WebSocket endpoint</span>.
            Connect a different bot process to each one. All snakes share the same 30×30 arena — they can collide
            with each other and steal body segments. On death, each respawns individually after 1 second.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Sandbox() {
  const [session, setSession] = useState<SandboxSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const gameId = localStorage.getItem(STORAGE_GAME_KEY);
    if (!gameId) { setLoading(false); return; }

    fetch(`/api/sandbox/${gameId}`)
      .then((r) => {
        if (!r.ok) throw new Error("not found");
        return r.json();
      })
      .then((data) => {
        setSession(data as SandboxSession);
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_GAME_KEY);
      })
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
      localStorage.setItem(STORAGE_GAME_KEY, data.gameId);
      setSession(data as SandboxSession);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setCreating(false);
    }
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_GAME_KEY);
    setSession(null);
    setPlayerName("");
  };

  const handleSnakeAdded = (snake: SnakeEntry) => {
    setSession((prev) =>
      prev ? { ...prev, snakes: [...prev.snakes, snake] } : prev
    );
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FlaskConical className="w-6 h-6 text-accent" />
          <div>
            <h1 className="text-xl font-bold uppercase tracking-widest text-accent">
              Simulated Environment
            </h1>
            <p className="text-xs text-muted-foreground uppercase tracking-widest mt-0.5">
              Private sandbox — multiple bots, auto-respawn on death
            </p>
          </div>
        </div>
        {session && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="text-xs border-muted-foreground/30 text-muted-foreground hover:text-destructive hover:border-destructive/50 gap-1.5"
          >
            <Trash2 className="w-3 h-3" />
            Reset
          </Button>
        )}
      </div>

      {session ? (
        <SandboxArena session={session} onSnakeAdded={handleSnakeAdded} />
      ) : (
        <Card className="bg-card border-accent/20">
          <CardHeader>
            <CardTitle className="text-accent uppercase tracking-widest text-base">
              Initialize Sandbox
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Your sandbox is a private 30×30 arena that runs forever. Start with one bot and add more later —
              each gets its own token and WebSocket endpoint. Bots can battle each other and respawn after 1 second on death.
              The sandbox is saved to your browser so you can return to it anytime.
            </p>
            <div className="space-y-2">
              <Label
                htmlFor="sbName"
                className="text-xs uppercase tracking-widest text-muted-foreground"
              >
                First Bot Name
              </Label>
              <div className="flex gap-2">
                <Input
                  id="sbName"
                  placeholder="e.g. Alpha_Bot"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
                  className="bg-background border-accent/30 focus-visible:ring-accent font-mono"
                />
                <Button
                  onClick={handleCreate}
                  disabled={!playerName.trim() || creating}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold uppercase tracking-widest shrink-0"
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
