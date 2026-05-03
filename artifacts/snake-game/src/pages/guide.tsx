import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookOpen, ChevronRight, Zap, Shield, TriangleAlert } from "lucide-react";

// ─── Architecture SVG ─────────────────────────────────────────────────────────

function ArchDiagram() {
  const packets = (pathId: string, fill: string, count: number, dur: number, offsets: number[]) =>
    offsets.slice(0, count).map((begin, i) => (
      <g key={`${pathId}-${i}`}>
        <circle r="3.5" fill={fill} opacity="0">
          <animate attributeName="opacity" values="0;1;1;0" dur={`${dur}s`} begin={`${begin}s`} repeatCount="indefinite" />
          <animateMotion dur={`${dur}s`} begin={`${begin}s`} repeatCount="indefinite">
            <mpath href={`#${pathId}`} />
          </animateMotion>
        </circle>
      </g>
    ));

  return (
    <div className="w-full">
      <svg
        viewBox="0 0 600 430"
        className="w-full max-w-2xl mx-auto block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <path id="p-db-s" d="M300,67 L300,130" />
          <path id="p-s-db" d="M300,130 L300,67" />
          <path id="p-s-b" d="M288,240 C288,278 150,278 150,315" />
          <path id="p-b-s" d="M150,315 C150,278 288,278 288,240" />
          <path id="p-s-sp" d="M312,240 C312,278 450,278 450,315" />
        </defs>

        {/* Static connection lines */}
        <path d="M300,67 L300,130" stroke="rgba(160,80,255,0.35)" fill="none" strokeWidth="2" strokeDasharray="5,4" />
        <path d="M288,240 C288,278 150,278 150,315" stroke="rgba(0,255,255,0.2)" fill="none" strokeWidth="2" strokeDasharray="5,4" />
        <path d="M312,240 C312,278 450,278 450,315" stroke="rgba(255,165,0,0.2)" fill="none" strokeWidth="2" strokeDasharray="5,4" />

        {/* DB ↔ Server packets */}
        {packets("p-db-s", "rgba(180,100,255,0.9)", 2, 1.6, [0, 0.8])}
        {packets("p-s-db", "rgba(180,100,255,0.6)", 1, 2.0, [1.0])}

        {/* Server → Bot packets (cyan) */}
        {packets("p-s-b", "#00ffff", 3, 2.0, [0, 0.65, 1.3])}

        {/* Bot → Server packets (magenta) */}
        {packets("p-b-s", "#ff00cc", 2, 2.2, [0.4, 1.5])}

        {/* Server → Spectator packets (orange) */}
        {packets("p-s-sp", "#ffaa00", 2, 2.0, [0.2, 1.1])}

        {/* ── DATABASE box ── */}
        <rect x="200" y="12" width="200" height="55" rx="6" fill="#050505" stroke="rgba(160,80,255,0.6)" strokeWidth="1.5" />
        <text x="300" y="36" textAnchor="middle" fill="#b060ff" fontSize="11" fontWeight="bold" fontFamily="monospace">DATABASE</text>
        <text x="300" y="54" textAnchor="middle" fill="rgba(176,96,255,0.55)" fontSize="9" fontFamily="monospace">PostgreSQL · games · players</text>

        {/* ── SERVER box ── */}
        <rect x="78" y="130" width="444" height="110" rx="8" fill="#050505" stroke="rgba(0,255,255,0.5)" strokeWidth="1.5" />
        <text x="300" y="152" textAnchor="middle" fill="#00ffff" fontSize="12" fontWeight="bold" fontFamily="monospace">SERVER  ·  Node.js / Express + WebSocket</text>

        {/* Game Engine inner */}
        <rect x="96" y="160" width="195" height="68" rx="4" fill="rgba(0,255,255,0.03)" stroke="rgba(0,255,255,0.22)" strokeWidth="1" />
        <text x="193" y="183" textAnchor="middle" fill="rgba(0,255,255,0.82)" fontSize="9" fontWeight="bold" fontFamily="monospace">GAME ENGINE</text>
        <text x="193" y="199" textAnchor="middle" fill="rgba(0,255,255,0.52)" fontSize="8" fontFamily="monospace">tick() @ 150–300 ms</text>
        <text x="193" y="213" textAnchor="middle" fill="rgba(0,255,255,0.42)" fontSize="7.5" fontFamily="monospace">portals · power-ups · fog · collision</text>
        <text x="193" y="224" textAnchor="middle" fill="rgba(0,255,255,0.42)" fontSize="7.5" fontFamily="monospace">food · respawn · speed boost</text>

        {/* Python Fallback inner */}
        <rect x="309" y="160" width="195" height="68" rx="4" fill="rgba(255,0,180,0.03)" stroke="rgba(255,0,180,0.22)" strokeWidth="1" />
        <text x="406" y="183" textAnchor="middle" fill="rgba(255,0,180,0.82)" fontSize="9" fontWeight="bold" fontFamily="monospace">PYTHON FALLBACK</text>
        <text x="406" y="199" textAnchor="middle" fill="rgba(255,0,180,0.52)" fontSize="8" fontFamily="monospace">runs if bot misses deadline</text>
        <text x="406" y="213" textAnchor="middle" fill="rgba(255,0,180,0.42)" fontSize="7.5" fontFamily="monospace">stdin ← tick JSON</text>
        <text x="406" y="224" textAnchor="middle" fill="rgba(255,0,180,0.42)" fontSize="7.5" fontFamily="monospace">stdout → "left" | "right" | "keep"</text>

        {/* ── BOT CLIENTS box ── */}
        <rect x="23" y="315" width="255" height="90" rx="6" fill="#050505" stroke="rgba(0,255,65,0.5)" strokeWidth="1.5" />
        <text x="150" y="340" textAnchor="middle" fill="#00ff41" fontSize="10" fontWeight="bold" fontFamily="monospace">BOT CLIENT(S)</text>
        <text x="150" y="357" textAnchor="middle" fill="rgba(0,255,65,0.65)" fontSize="8" fontFamily="monospace">ws://…/api/ws?token=TOKEN</text>
        <text x="150" y="372" textAnchor="middle" fill="rgba(0,255,65,0.48)" fontSize="7.5" fontFamily="monospace">Python · Go · JS · any language</text>
        <text x="150" y="386" textAnchor="middle" fill="rgba(0,255,65,0.36)" fontSize="7" fontFamily="monospace">one WebSocket per snake</text>

        {/* ── SPECTATOR box ── */}
        <rect x="322" y="315" width="255" height="90" rx="6" fill="#050505" stroke="rgba(255,165,0,0.5)" strokeWidth="1.5" />
        <text x="449" y="340" textAnchor="middle" fill="#ffaa00" fontSize="10" fontWeight="bold" fontFamily="monospace">SPECTATOR</text>
        <text x="449" y="357" textAnchor="middle" fill="rgba(255,165,0,0.65)" fontSize="8" fontFamily="monospace">ws://…/api/spectate/:gameId</text>
        <text x="449" y="372" textAnchor="middle" fill="rgba(255,165,0,0.48)" fontSize="7.5" fontFamily="monospace">receives gameState each tick</text>
        <text x="449" y="386" textAnchor="middle" fill="rgba(255,165,0,0.36)" fontSize="7" fontFamily="monospace">read-only · browser or custom tool</text>
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 mt-3 text-[10px] font-mono text-muted-foreground">
        {[
          { color: "bg-cyan-400", label: "Server → Bot  (tick / gameState / connected)" },
          { color: "bg-pink-500", label: "Bot → Server  (move)" },
          { color: "bg-orange-400", label: "Server → Spectator  (gameState)" },
          { color: "bg-purple-400", label: "Server ↔ Database  (SQL)" },
        ].map(({ color, label }) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${color} shrink-0`} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Tick Cycle ────────────────────────────────────────────────────────────────

const TICK_STEPS = [
  {
    who: "SERVER" as const,
    title: "Broadcast tick",
    detail: 'Sends { type: "tick", tick: N, snake: {…}, viewMap: [[…]], powerUps, portals, fogActive }',
    arrow: "↓  to all connected bots",
  },
  {
    who: "BOT" as const,
    title: "Receive & think",
    detail: "Reads viewMap, snake state, and power-ups. Runs your decision logic.",
    arrow: "↓  decide: left / right / keep",
  },
  {
    who: "BOT" as const,
    title: "Send move",
    detail: 'Sends { type: "move", move: "left" | "right" | "keep" } back to server.',
    arrow: "↑  to server",
  },
  {
    who: "SERVER" as const,
    title: "Collect moves",
    detail: "Accepts the last move received before the deadline (= start of next tick).",
    arrow: "↓  deadline window closes",
  },
  {
    who: "SERVER" as const,
    title: "Python fallback",
    detail: "If no move arrived: spawn fallback.py with tick JSON on stdin. Must print left / right / keep to stdout within 80% of tick duration.",
    arrow: "↓  or: snake continues straight",
  },
  {
    who: "SERVER" as const,
    title: "Advance game state",
    detail: "Apply directions → detect collisions → collect food/power-ups → portal teleport → speed bonus step → broadcast → loop ↩",
    arrow: "↺  back to step 1",
  },
];

function TickCycle() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setActive((s) => (s + 1) % TICK_STEPS.length), 700);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="grid grid-cols-1 gap-0 max-w-xl mx-auto">
      {TICK_STEPS.map((step, i) => {
        const isServer = step.who === "SERVER";
        const isActive = active === i;
        return (
          <div key={i} className="flex gap-0">
            {/* Left column: who label */}
            <div className="flex flex-col items-center w-20 shrink-0">
              <div
                className={`text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-sm border transition-all duration-300 ${
                  isServer
                    ? isActive
                      ? "bg-primary/20 border-primary text-primary"
                      : "bg-primary/5 border-primary/20 text-primary/50"
                    : isActive
                    ? "bg-accent/20 border-accent text-accent"
                    : "bg-accent/5 border-accent/20 text-accent/50"
                }`}
              >
                {step.who}
              </div>
              {i < TICK_STEPS.length - 1 && (
                <div className={`flex-1 w-px min-h-[32px] mt-1 transition-colors duration-300 ${isActive ? (isServer ? "bg-primary/40" : "bg-accent/40") : "bg-border/40"}`} />
              )}
            </div>

            {/* Right column: step card */}
            <div
              className={`ml-3 mb-2 flex-1 border rounded-md px-4 py-3 transition-all duration-300 ${
                isActive
                  ? isServer
                    ? "border-primary/60 bg-primary/6 shadow-[0_0_12px_rgba(0,255,255,0.08)]"
                    : "border-accent/60 bg-accent/6 shadow-[0_0_12px_rgba(255,0,187,0.08)]"
                  : "border-border/30 bg-card/50"
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[10px] font-mono font-bold text-muted-foreground/60`}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={`text-xs font-bold uppercase tracking-widest ${
                    isActive ? (isServer ? "text-primary" : "text-accent") : "text-foreground/70"
                  }`}
                >
                  {step.title}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{step.detail}</p>
              {isActive && (
                <div className={`mt-1.5 text-[10px] font-mono ${isServer ? "text-primary/60" : "text-accent/60"}`}>
                  {step.arrow}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Message Cards ─────────────────────────────────────────────────────────────

function MsgField({ name, type, desc }: { name: string; type: string; desc: string }) {
  return (
    <div className="grid grid-cols-[110px_80px_1fr] gap-x-3 text-[11px] items-baseline font-mono">
      <span className="text-primary/80 truncate">{name}</span>
      <span className="text-accent/70 truncate">{type}</span>
      <span className="text-muted-foreground">{desc}</span>
    </div>
  );
}

function MessageCards() {
  const received = [
    {
      type: "connected",
      color: "border-primary/40 text-primary",
      dir: "← server",
      desc: "Sent once immediately after your WebSocket connects.",
      fields: [
        { name: "playerId", type: "string", desc: "Your snake's UUID" },
        { name: "gameId", type: "string", desc: "The game you joined" },
        { name: "gameState", type: "object", desc: "Full initial state snapshot" },
      ],
    },
    {
      type: "tick",
      color: "border-cyan-500/40 text-cyan-400",
      dir: "← server",
      desc: "Sent every tick. This is your primary control input.",
      fields: [
        { name: "tick", type: "number", desc: "Current tick number" },
        { name: "snake.head", type: "{x,y}", desc: "Your head position" },
        { name: "snake.direction", type: "string", desc: "Current heading" },
        { name: "snake.hasShield", type: "boolean", desc: "Shield active?" },
        { name: "snake.speedBoostUntil", type: "number", desc: "Tick when speed expires" },
        { name: "viewMap", type: "number[][]", desc: "Local grid (0-9 codes)" },
        { name: "powerUps", type: "array", desc: "All active power-ups" },
        { name: "portals", type: "array", desc: "All active portal pairs" },
        { name: "fogActive", type: "boolean", desc: "Fog limits view radius to 3" },
      ],
    },
    {
      type: "gameState",
      color: "border-border/40 text-muted-foreground",
      dir: "← server",
      desc: "Also sent every tick. Contains all snakes + full board — useful for spectators and advanced bots.",
      fields: [
        { name: "snakes[].body", type: "Coord[]", desc: "Full body segments array" },
        { name: "snakes[].hasShield", type: "boolean", desc: "Shield status" },
        { name: "snakes[].hasSpeed", type: "boolean", desc: "Speed boost active" },
        { name: "foods", type: "Coord[]", desc: "All food positions" },
        { name: "powerUps", type: "array", desc: "Active power-ups on board" },
        { name: "portals", type: "array", desc: "Active portals (label + pairId)" },
        { name: "fogActive", type: "boolean", desc: "Fog event status" },
      ],
    },
  ];

  const sent = [
    {
      type: "move",
      color: "border-accent/40 text-accent",
      dir: "→ server",
      desc: "Send exactly one per tick. Only the last move received before the deadline counts.",
      fields: [
        { name: "type", type: '"move"', desc: "Must be the literal string \"move\"" },
        { name: "move", type: "string", desc: '"left" | "right" | "keep"' },
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-primary inline-block" />
          Messages you receive
        </div>
        {received.map((m) => (
          <Card key={m.type} className="bg-card border-primary/15">
            <CardHeader className="pb-2 pt-3 px-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={`font-mono text-[10px] ${m.color}`}>{m.type}</Badge>
                <span className="text-[10px] font-mono text-muted-foreground/60">{m.dir}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{m.desc}</p>
            </CardHeader>
            <CardContent className="px-4 pb-3 space-y-1 border-t border-primary/8 pt-2">
              {m.fields.map((f) => <MsgField key={f.name} {...f} />)}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-accent inline-block" />
          Messages you send
        </div>
        {sent.map((m) => (
          <Card key={m.type} className="bg-card border-accent/15">
            <CardHeader className="pb-2 pt-3 px-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={`font-mono text-[10px] ${m.color}`}>{m.type}</Badge>
                <span className="text-[10px] font-mono text-muted-foreground/60">{m.dir}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{m.desc}</p>
            </CardHeader>
            <CardContent className="px-4 pb-3 space-y-1 border-t border-accent/8 pt-2">
              {m.fields.map((f) => <MsgField key={f.name} {...f} />)}
            </CardContent>
          </Card>
        ))}

        {/* viewMap codes reference */}
        <Card className="bg-card border-border/20">
          <CardHeader className="pb-2 pt-3 px-4">
            <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">viewMap cell codes</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3">
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              {[
                ["0", "text-muted-foreground/40", "empty"],
                ["1", "text-muted-foreground/50", "wall / OOB"],
                ["2", "text-primary", "your head"],
                ["3", "text-primary/60", "your body"],
                ["4", "text-destructive", "enemy head"],
                ["5", "text-destructive/60", "enemy body"],
                ["6", "text-accent", "food"],
                ["7", "text-yellow-400", "speed boost PU"],
                ["8", "text-cyan-400", "shield PU"],
                ["9", "text-purple-400", "portal"],
              ].map(([code, cls, label]) => (
                <div key={code} className="flex items-center gap-2 text-[11px] font-mono">
                  <span className={`w-4 text-center font-bold ${cls}`}>{code}</span>
                  <span className="text-muted-foreground">{label}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Game Mechanics ────────────────────────────────────────────────────────────

function MechanicsSection() {
  const items = [
    {
      icon: <Zap className="w-4 h-4 text-yellow-400" />,
      title: "Speed Boost",
      color: "border-yellow-500/30",
      points: [
        "Spawns randomly on the grid (viewMap code 7)",
        "Collecting it doubles movement speed for 20 ticks",
        "Your snake takes one extra step every tick",
        "Gold head glow + ⚡ visual indicator while active",
      ],
    },
    {
      icon: <Shield className="w-4 h-4 text-cyan-400" />,
      title: "Shield",
      color: "border-cyan-500/30",
      points: [
        "Spawns randomly on the grid (viewMap code 8)",
        "Absorbs the next fatal collision — wall, head-on, or body wipe",
        "On block: shield is consumed + body is halved",
        "Cyan head + animated hexagon aura while active",
      ],
    },
    {
      icon: <span className="text-purple-400 font-mono text-sm font-bold">⊗</span>,
      title: "Portals",
      color: "border-purple-500/30",
      points: [
        "Appear in pairs (viewMap code 9), same label (P1, P2…)",
        "Moving your head into a portal instantly teleports you to its pair",
        "Portals disappear after ~130 ticks",
        "Must be ≥8 cells apart when spawned",
      ],
    },
    {
      icon: <TriangleAlert className="w-4 h-4 text-green-400" />,
      title: "Fog of War",
      color: "border-green-500/30",
      points: [
        "Random event lasting ~28 ticks",
        "Shrinks your viewMap radius to 3 regardless of length",
        "state.fogActive = true in tick message",
        "Dark overlay + noise particles on the arena canvas",
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {items.map((item) => (
        <Card key={item.title} className={`bg-card ${item.color}`}>
          <CardHeader className="pb-1 pt-4 px-4">
            <div className="flex items-center gap-2">
              {item.icon}
              <CardTitle className="text-xs uppercase tracking-widest">{item.title}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <ul className="space-y-1">
              {item.points.map((p, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                  <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-border" />
                  {p}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Collision rules ───────────────────────────────────────────────────────────

function CollisionSection() {
  const rules = [
    { label: "Wall hit", color: "text-destructive", outcome: "Death (or shield absorbs)" },
    { label: "Head-on", color: "text-destructive", outcome: "Both snakes die (or shield absorbs for each independently)" },
    { label: "Hit enemy body", color: "text-yellow-400", outcome: "Steal all segments from hit point → they lose that section, you grow" },
    { label: "Self-loop", color: "text-primary/70", outcome: "Body is cut back to the collision point — no death" },
    { label: "Eat food", color: "text-accent", outcome: "Grow by 1, new food spawns immediately" },
    { label: "Collect power-up", color: "text-cyan-400", outcome: "Power-up removed from board, effect applies to your snake" },
    { label: "Enter portal", color: "text-purple-400", outcome: "Instantly teleported to the paired portal exit" },
  ];

  return (
    <div className="bg-black border border-primary/15 rounded-lg overflow-hidden">
      <div className="px-4 py-2 border-b border-primary/10 text-[10px] uppercase tracking-widest text-muted-foreground font-mono">
        Collision resolution order
      </div>
      {rules.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-[160px_1fr] gap-4 px-4 py-2 border-b border-primary/6 last:border-0 text-xs font-mono"
        >
          <span className={`font-bold ${r.color}`}>{r.label}</span>
          <span className="text-muted-foreground">{r.outcome}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Guide() {
  return (
    <div className="max-w-4xl mx-auto p-6 space-y-14">
      {/* Header */}
      <header className="flex items-start gap-4 border-b border-primary/20 pb-6">
        <BookOpen className="w-7 h-7 text-primary mt-0.5 shrink-0" />
        <div>
          <h1 className="text-2xl font-bold uppercase tracking-widest text-primary">How It Works</h1>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed max-w-2xl">
            Your bot connects via WebSocket and competes by responding to tick messages. Every{" "}
            <span className="text-foreground font-bold">150–300 ms</span> the server advances the
            game — your program must read the board and send a move before the next tick fires.
          </p>
        </div>
      </header>

      {/* Architecture */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Network Architecture
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          The server hosts all game logic. Each bot opens its own WebSocket using a unique token.
          The Python Fallback runs server-side when your bot misses the tick deadline.
          Spectators connect to a separate read-only endpoint.
        </p>
        <ArchDiagram />
      </section>

      {/* Tick cycle */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Per-Tick Program Flow
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          The highlighted step shows the current active phase cycling in real time.
          Every tick completes this loop — your bot has the window between steps 1 and 4.
        </p>
        <TickCycle />
      </section>

      {/* Message Protocol */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Message Protocol
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          All messages are JSON-encoded strings sent over the WebSocket.
          Your bot only needs to handle <span className="text-foreground font-mono">tick</span> and send{" "}
          <span className="text-foreground font-mono">move</span> — but the other messages can be
          useful for advanced strategies.
        </p>
        <MessageCards />
      </section>

      {/* Game mechanics */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Power-ups, Portals &amp; Events
        </h2>
        <MechanicsSection />
      </section>

      {/* Collision rules */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary border-l-2 border-primary pl-3">
          Collision Rules
        </h2>
        <CollisionSection />
      </section>
    </div>
  );
}
