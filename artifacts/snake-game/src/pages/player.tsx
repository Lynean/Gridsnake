import { useState, useEffect } from "react";
import { useRoute } from "wouter";
import { useGetPlayer, getGetPlayerQueryKey, useSetFallbackCode } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Copy, Terminal, CheckCircle2, Server, AlertCircle, Wifi, WifiOff, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

const DEFAULT_FALLBACK_CODE = `import json, sys

state = json.loads(sys.stdin.read())
snake = state["snake"]
foods = state["foods"]
view  = state["viewMap"]   # 2D grid, snake is always at center

# viewMap values:
#  0 = empty       1 = wall         2 = my head (center)
#  3 = my body     4 = enemy head   5 = enemy body   6 = food
#  7 = speed boost 8 = shield       9 = portal

# Active effects on your snake:
#  snake["hasShield"]       → True while shield is active
#  snake["speedBoostUntil"] → tick when speed expires (0 = none)
#  state["fogActive"]       → True when fog limits your view radius

# Simple example: just keep going straight
print("keep")  # must print exactly: left | right | keep`;

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    if (label) toast({ title: `${label} copied` });
  };
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleCopy}
      className="border-primary/40 hover:bg-primary/10 shrink-0"
      data-testid={`copy-${label?.toLowerCase().replace(/\s/g, "-")}`}
    >
      {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
    </Button>
  );
}

function CodeBlock({ children, className = "" }: { children: string; className?: string }) {
  return (
    <pre className={`bg-black border border-primary/15 rounded p-3 text-xs font-mono text-primary/80 overflow-x-auto whitespace-pre-wrap leading-relaxed ${className}`}>
      {children}
    </pre>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-bold mb-1.5">
      {children}
    </div>
  );
}

export default function Player() {
  const [, params] = useRoute("/player/:playerId");
  const playerId = params?.playerId as string;
  const { toast } = useToast();

  const [token, setToken] = useState("");
  const [wsUrl, setWsUrl] = useState("");
  const [fallbackCode, setFallbackCode] = useState(DEFAULT_FALLBACK_CODE);

  useEffect(() => {
    if (playerId) {
      const storedToken = sessionStorage.getItem(`player_token_${playerId}`);
      const storedWs = sessionStorage.getItem(`player_ws_${playerId}`);
      if (storedToken) setToken(storedToken);
      if (storedWs) setWsUrl(storedWs);
    }
  }, [playerId]);

  const { data: player, isLoading } = useGetPlayer(playerId, {
    query: {
      enabled: !!playerId,
      queryKey: getGetPlayerQueryKey(playerId),
      refetchInterval: 3000,
    }
  });

  const setFallbackCodeMutation = useSetFallbackCode({
    mutation: {
      onSuccess: () => {
        toast({
          title: "Fallback routine saved",
          description: "Will run when your bot misses a tick deadline.",
        });
      },
      onError: (err: any) => {
        toast({ title: "Save failed", description: err.message, variant: "destructive" });
      }
    }
  });

  const handleSaveFallback = () => {
    if (!token || !playerId) return;
    setFallbackCodeMutation.mutate({ playerId, data: { code: fallbackCode, token } });
  };

  if (isLoading || !player) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Terminal className="w-10 h-10 text-primary animate-pulse" />
      </div>
    );
  }

  const tickSampleJson = `{
  "type": "tick",
  "tick": 42,
  "snake": {
    "head": { "x": 20, "y": 15 },
    "body": [{ "x": 20, "y": 15 }, { "x": 20, "y": 16 }, ...],
    "direction": "up",
    "length": 5,
    "alive": true,
    "kills": 0,
    "hasShield": false,
    "speedBoostUntil": 0
  },
  "foods": [{ "x": 18, "y": 12 }, { "x": 33, "y": 7 }, ...],
  "powerUps": [{ "id": "...", "type": "speed", "x": 10, "y": 8 }],
  "portals": [{ "id": "...", "pairId": "...", "label": 1, "x": 5, "y": 22 }],
  "viewMap": [[0,0,1,...], [0,6,0,...], ...],
  "fogActive": false,
  "gridWidth": 40,
  "gridHeight": 40
}`;

  const moveJson = `{ "type": "move", "move": "left" }
{ "type": "move", "move": "right" }
{ "type": "move", "move": "keep" }`;

  const connectSnippet = `import asyncio, json
import websockets

TOKEN = "${token || "YOUR_TOKEN_HERE"}"
WS_URL = "${wsUrl || "wss://…/api/ws?token=TOKEN"}"

async def bot():
    async with websockets.connect(WS_URL) as ws:
        async for raw in ws:
            msg = json.loads(raw)

            if msg["type"] == "tick":
                snake = msg["snake"]
                # decide your move here
                move = decide(snake, msg["foods"], msg["viewMap"])
                await ws.send(json.dumps({"type": "move", "move": move}))

def decide(snake, foods, view):
    # your logic — must return "left", "right", or "keep"
    return "keep"

asyncio.run(bot())`;

  const viewMapLegend = [
    { code: "0", label: "Empty cell" },
    { code: "1", label: "Wall / out of bounds" },
    { code: "2", label: "Your head (always at center)" },
    { code: "3", label: "Your body" },
    { code: "4", label: "Enemy head" },
    { code: "5", label: "Enemy body" },
    { code: "6", label: "Food" },
    { code: "7", label: "Speed boost power-up (×2 speed for 20 ticks)" },
    { code: "8", label: "Shield power-up (absorbs one fatal hit)" },
    { code: "9", label: "Portal (teleports to its paired portal)" },
  ];

  const viewMapExample = `0 0 0 0 0 0 0
0 0 6 0 0 0 0   ← food at (-2, -2) from you
0 0 0 5 0 0 0   ← enemy body nearby
0 0 3 2 0 0 0   ← your body(3) + your head(2) = center
0 0 3 0 0 0 0
0 0 0 0 0 0 0
0 0 0 0 0 0 0`;

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8 bg-background min-h-screen text-foreground">

      {/* Header */}
      <header className="border-b border-primary/20 pb-5 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold uppercase tracking-widest text-primary flex items-center gap-3">
            <Terminal className="w-6 h-6" />
            {player.name}
          </h1>
          <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">Bot control panel</p>
        </div>
        {player.connected ? (
          <Badge className="bg-primary/20 text-primary border border-primary/50 uppercase tracking-widest gap-1.5">
            <Wifi className="w-3 h-3" /> Connected
          </Badge>
        ) : (
          <Badge variant="outline" className="border-muted-foreground/30 text-muted-foreground uppercase tracking-widest gap-1.5">
            <WifiOff className="w-3 h-3" /> Not connected
          </Badge>
        )}
      </header>

      {/* Connection credentials */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Connection Credentials
        </h2>
        {!token ? (
          <div className="border border-destructive/30 bg-destructive/10 p-4 rounded text-sm text-destructive">
            Token not found in this browser session. Did you join from a different device?
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <SectionLabel>WebSocket endpoint</SectionLabel>
              <div className="flex gap-2 items-stretch">
                <div className="flex-1 bg-black border border-primary/20 p-2.5 rounded text-xs font-mono text-primary/70 break-all select-all leading-relaxed">
                  {wsUrl}
                </div>
                <CopyButton text={wsUrl} label="Endpoint" />
              </div>
            </div>
            <div className="space-y-1.5">
              <SectionLabel>Authentication token</SectionLabel>
              <div className="flex gap-2 items-stretch">
                <div className="flex-1 bg-black border border-primary/20 p-2.5 rounded text-xs font-mono text-primary/70 truncate select-all">
                  {token}
                </div>
                <CopyButton text={token} label="Token" />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Protocol reference */}
      <section className="space-y-6">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Protocol Reference
        </h2>

        {/* Tick cycle diagram */}
        <Card className="bg-card border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Tick cycle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Every <span className="text-foreground font-bold">tickDuration ms</span> the server advances the game by one step.
              Before each step it collects all pending moves, then resolves collisions, then broadcasts the new state.
            </p>
            <div className="flex flex-col gap-1 font-mono text-xs">
              {[
                ["SERVER", "Broadcasts  { type: \"tick\", … }  to your bot", "text-primary"],
                ["BOT", "Reads the message, decides a move", "text-accent"],
                ["BOT", "Sends  { type: \"move\", move: \"left\"|\"right\"|\"keep\" }", "text-accent"],
                ["SERVER", "Deadline: move must arrive before the next tick fires", "text-primary"],
                ["SERVER", "If no move received → Python fallback runs, or snake keeps going straight", "text-muted-foreground"],
                ["SERVER", "Advances game state, repeat ↩", "text-primary"],
              ].map(([who, what, color], i) => (
                <div key={i} className="flex gap-3 items-baseline">
                  <span className={`w-14 shrink-0 font-bold ${color}`}>{who}</span>
                  <ChevronRight className="w-3 h-3 shrink-0 text-border mt-0.5" />
                  <span className="text-muted-foreground">{what}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Messages you receive */}
        <div className="space-y-4">
          <SectionLabel>Messages you receive</SectionLabel>

          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Badge variant="outline" className="font-mono text-[10px] border-primary/40 text-primary">type: "connected"</Badge>
                <span className="text-xs text-muted-foreground">— sent once, right after you connect</span>
              </div>
              <CodeBlock>{`{ "type": "connected", "playerId": "…", "gameId": "…", "gameState": { … } }`}</CodeBlock>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Badge variant="outline" className="font-mono text-[10px] border-accent/40 text-accent">type: "tick"</Badge>
                <span className="text-xs text-muted-foreground">— sent every tick while game is running. <strong className="text-foreground">This is your primary input.</strong></span>
              </div>
              <CodeBlock>{tickSampleJson}</CodeBlock>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground ml-1">
                <li><span className="text-foreground font-mono">snake.direction</span> — your current heading: <span className="font-mono">"up" | "down" | "left" | "right"</span></li>
                <li><span className="text-foreground font-mono">snake.body[0]</span> — always the head (same as <span className="font-mono">snake.head</span>)</li>
                <li><span className="text-foreground font-mono">foods</span> — <strong className="text-foreground">all</strong> food positions on the full grid</li>
                <li><span className="text-foreground font-mono">viewMap</span> — local grid centered on your head (see below)</li>
              </ul>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Badge variant="outline" className="font-mono text-[10px] border-border text-muted-foreground">type: "gameState"</Badge>
                <span className="text-xs text-muted-foreground">— also sent every tick, contains all snakes + foods (useful for spectating or advanced bots)</span>
              </div>
              <CodeBlock>{`{ "type": "gameState", "gameState": { "tick": 42, "status": "running",
  "snakes": [{ "playerId": "…", "head": {…}, "body": […], "direction": "up",
              "length": 5, "alive": true, "color": "#00ff41" }, …],
  "foods": [{…}, …], "gridWidth": 40, "gridHeight": 40 } }`}</CodeBlock>
            </div>
          </div>
        </div>

        {/* Message you send */}
        <div className="space-y-2">
          <SectionLabel>Message you send</SectionLabel>
          <p className="text-xs text-muted-foreground">
            Send one move per tick. If you send multiple, only the last one before the deadline counts.
            Missing a tick = your Python fallback runs, or the snake continues straight.
          </p>
          <CodeBlock>{moveJson}</CodeBlock>
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground ml-1">
            <li><span className="text-foreground font-mono">"left"</span> — turn 90° to the left relative to current heading</li>
            <li><span className="text-foreground font-mono">"right"</span> — turn 90° to the right relative to current heading</li>
            <li><span className="text-foreground font-mono">"keep"</span> — continue straight ahead (no turn)</li>
          </ul>
        </div>

        {/* viewMap */}
        <div className="space-y-2">
          <SectionLabel>viewMap — local grid</SectionLabel>
          <p className="text-xs text-muted-foreground leading-relaxed">
            A 2D array (row-major) centered on your head. Radius starts at 3 and grows by 1 for every 2 segments of length, so longer snakes see farther.
            Row 0 is the top, column 0 is the left. Your head is always at <span className="text-foreground font-mono">viewMap[radius][radius]</span>.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Cell values</div>
              <div className="bg-black border border-primary/15 rounded p-3 space-y-1">
                {viewMapLegend.map(({ code, label }) => (
                  <div key={code} className="flex items-center gap-3 text-xs font-mono">
                    <span className={`w-4 text-center font-bold ${
                      code === "2" ? "text-primary" :
                      code === "3" ? "text-primary/60" :
                      code === "4" ? "text-destructive" :
                      code === "5" ? "text-destructive/60" :
                      code === "6" ? "text-accent" :
                      code === "1" ? "text-muted-foreground/50" :
                      code === "7" ? "text-yellow-400" :
                      code === "8" ? "text-cyan-400" :
                      code === "9" ? "text-purple-400" :
                      "text-muted-foreground"
                    }`}>{code}</span>
                    <span className="text-muted-foreground">{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Example (7×7, snake heading up)</div>
              <CodeBlock className="text-[11px]">{viewMapExample}</CodeBlock>
            </div>
          </div>
        </div>

        {/* Rules */}
        <div className="space-y-2">
          <SectionLabel>Collision rules</SectionLabel>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            <li className="flex gap-2"><span className="text-destructive font-bold shrink-0">Death</span> Hit the grid edge or the head of another snake.</li>
            <li className="flex gap-2"><span className="text-accent font-bold shrink-0">Steal</span> Hit another snake&apos;s body → their tail from that point is cut off and added to your length.</li>
            <li className="flex gap-2"><span className="text-primary font-bold shrink-0">Self-loop</span> Your head hits your own body → the loop is cut (tail removed back to the collision point).</li>
            <li className="flex gap-2"><span className="text-chart-3 font-bold shrink-0">Food</span> Eating food spawns a new food and grows your snake by one segment.</li>
          </ul>
        </div>

        {/* Example bot */}
        <div className="space-y-2">
          <SectionLabel>Minimal Python bot (websockets library)</SectionLabel>
          <div className="relative">
            <CodeBlock>{connectSnippet}</CodeBlock>
            <div className="absolute top-2 right-2">
              <CopyButton text={connectSnippet} label="Bot snippet" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Install with: <span className="font-mono text-foreground">pip install websockets</span>
          </p>
        </div>
      </section>

      {/* Fallback code */}
      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-widest text-accent border-l-2 border-accent pl-3">
            Python Fallback Routine
          </h2>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
            If your bot doesn&apos;t respond within the tick deadline, this code runs server-side.
            It receives the <span className="font-mono text-foreground">tick</span> message JSON on <span className="font-mono text-foreground">stdin</span> and must
            print exactly <span className="font-mono text-foreground">left</span>, <span className="font-mono text-foreground">right</span>, or <span className="font-mono text-foreground">keep</span> to stdout.
            Only Python standard library — no third-party packages.
            Timeout: 80% of tick duration.
          </p>
        </div>
        <textarea
          className="w-full bg-black border border-accent/30 rounded p-4 font-mono text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent resize-none min-h-[240px]"
          value={fallbackCode}
          onChange={(e) => setFallbackCode(e.target.value)}
          spellCheck={false}
          data-testid="textarea-fallback-code"
        />
        <Button
          onClick={handleSaveFallback}
          disabled={!token || setFallbackCodeMutation.isPending}
          className="w-full bg-accent text-accent-foreground hover:bg-accent/90 uppercase tracking-widest font-bold"
          data-testid="button-save-fallback"
        >
          {setFallbackCodeMutation.isPending ? "Saving…" : "Save Fallback Routine"}
        </Button>
        {!token && (
          <p className="text-xs text-muted-foreground text-center">
            Token not found in this session — rejoin from the game lobby to save a fallback.
          </p>
        )}
      </section>
    </div>
  );
}
