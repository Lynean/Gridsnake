import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Loader2, RefreshCw, Crown, Swords, FlaskConical } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";

interface LeaderboardEntry {
  rank: number;
  playerId: string;
  playerName: string;
  snakeLength: number;
  alive: boolean;
  kills: number;
}

interface GameLeaderboard {
  gameId: string;
  gameName: string;
  status: string;
  tick: number;
  snakeCount: number;
  entries: LeaderboardEntry[];
}

interface LeaderboardData {
  arena: GameLeaderboard[];
  sandbox: GameLeaderboard[];
}

async function fetchLeaderboard(): Promise<LeaderboardData> {
  const res = await fetch("/api/leaderboard");
  if (!res.ok) throw new Error("Failed to fetch leaderboard");
  return res.json() as Promise<LeaderboardData>;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "running")
    return (
      <Badge className="bg-primary/20 text-primary border border-primary/40 text-[9px] uppercase tracking-widest gap-1 animate-pulse px-2 h-5">
        ● LIVE
      </Badge>
    );
  if (status === "lobby")
    return (
      <Badge variant="outline" className="border-yellow-500/40 text-yellow-400 text-[9px] uppercase tracking-widest px-2 h-5">
        LOBBY
      </Badge>
    );
  return (
    <Badge variant="outline" className="border-muted-foreground/30 text-muted-foreground text-[9px] uppercase tracking-widest px-2 h-5">
      FINISHED
    </Badge>
  );
}

function RankMedal({ rank }: { rank: number }) {
  if (rank === 1) return <Crown className="w-3.5 h-3.5 text-yellow-400" />;
  if (rank === 2) return <span className="text-[11px] font-bold text-gray-400 font-mono">#2</span>;
  if (rank === 3) return <span className="text-[11px] font-bold text-amber-600 font-mono">#3</span>;
  return <span className="text-[11px] font-mono text-muted-foreground/60">#{rank}</span>;
}

function GameCard({ game, showKills }: { game: GameLeaderboard; showKills: boolean }) {
  const colsClass = showKills
    ? "grid-cols-[28px_1fr_52px_36px_44px]"
    : "grid-cols-[28px_1fr_52px_36px]";

  return (
    <Card className="bg-card border-primary/15 overflow-hidden">
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <CardTitle className="text-sm font-bold uppercase tracking-widest text-accent">
              {game.gameName}
            </CardTitle>
            <StatusBadge status={game.status} />
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="text-foreground/50">TICK</span>
              <span className="text-foreground font-bold">{game.tick.toLocaleString()}</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="text-foreground/50">PLAYERS</span>
              <span className="text-foreground font-bold">{game.snakeCount}</span>
            </span>
            <Link
              href={`/game/${game.gameId}`}
              className="text-primary/60 hover:text-primary transition-colors uppercase tracking-widest"
            >
              Spectate →
            </Link>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4">
        {game.entries.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 font-mono">No snakes yet</p>
        ) : (
          <div>
            {/* Table header */}
            <div className={`grid ${colsClass} gap-2 text-[9px] uppercase tracking-widest text-muted-foreground/50 font-mono px-2 pb-1.5 border-b border-primary/8`}>
              <span>#</span>
              <span>Name</span>
              <span className="text-right">Length</span>
              <span className="text-center">Live</span>
              {showKills && <span className="text-right">Kills</span>}
            </div>

            {/* Rows */}
            {game.entries.map((entry) => (
              <div
                key={entry.playerId}
                className={`grid ${colsClass} gap-2 items-center px-2 py-1.5 text-xs font-mono rounded transition-colors ${
                  entry.rank === 1
                    ? "bg-yellow-400/5 border border-yellow-400/10"
                    : "border border-transparent"
                } mt-1`}
              >
                <div className="flex items-center justify-center h-4">
                  <RankMedal rank={entry.rank} />
                </div>
                <span className={`truncate ${entry.alive ? "text-foreground" : "text-muted-foreground/60"}`}>
                  {entry.playerName}
                </span>
                <span
                  className={`text-right font-bold tabular-nums ${
                    entry.rank === 1
                      ? "text-yellow-400"
                      : entry.rank === 2
                      ? "text-gray-300"
                      : entry.rank === 3
                      ? "text-amber-600"
                      : "text-primary"
                  }`}
                >
                  {entry.snakeLength}
                </span>
                <span className="text-center">
                  {entry.alive ? (
                    <span className="text-primary text-[13px]">●</span>
                  ) : (
                    <span className="text-destructive/50 text-[11px]">✕</span>
                  )}
                </span>
                {showKills && (
                  <span className={`text-right tabular-nums ${entry.kills > 0 ? "text-destructive font-bold" : "text-muted-foreground/40"}`}>
                    {entry.kills > 0 ? entry.kills : "—"}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState({ tab }: { tab: "arena" | "sandbox" }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
      <Trophy className="w-14 h-14 text-muted-foreground/20" />
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          No {tab === "arena" ? "arena" : "sandbox"} games yet
        </p>
        <p className="text-xs text-muted-foreground/60 mt-1">
          {tab === "arena"
            ? "Create an instance on the Online Arena page to get started."
            : "Initialize a sandbox environment to start testing your bot."}
        </p>
      </div>
      {tab === "arena" ? (
        <Link href="/" className="text-xs font-bold uppercase tracking-widest text-primary hover:text-primary/80 transition-colors flex items-center gap-1.5">
          <Swords className="w-3.5 h-3.5" /> Go to Online Arena →
        </Link>
      ) : (
        <Link href="/sandbox" className="text-xs font-bold uppercase tracking-widest text-accent hover:text-accent/80 transition-colors flex items-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5" /> Go to My Sandbox →
        </Link>
      )}
    </div>
  );
}

export default function Leaderboard() {
  const [tab, setTab] = useState<"arena" | "sandbox">("arena");

  const { data, isLoading, isError, dataUpdatedAt } = useQuery({
    queryKey: ["leaderboard"],
    queryFn: fetchLeaderboard,
    refetchInterval: 5000,
  });

  const games = tab === "arena" ? (data?.arena ?? []) : (data?.sandbox ?? []);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Trophy className="w-6 h-6 text-yellow-400" />
          <div>
            <h1 className="text-xl font-bold uppercase tracking-widest text-foreground">Leaderboard</h1>
            <p className="text-xs text-muted-foreground uppercase tracking-widest mt-0.5">
              Rankings by snake length · live
            </p>
          </div>
        </div>
        {dataUpdatedAt > 0 && (
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
            <RefreshCw className="w-3 h-3" />
            Auto-refreshes every 5 s
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-0 border-b border-primary/15">
        {(["arena", "sandbox"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold uppercase tracking-widest border-b-2 -mb-[2px] transition-colors ${
              tab === t
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "arena" ? (
              <><Swords className="w-3.5 h-3.5" /> Online Arena</>
            ) : (
              <><FlaskConical className="w-3.5 h-3.5" /> Sandbox</>
            )}
            {data && (
              <span className={`ml-1 px-1.5 py-0.5 rounded text-[9px] ${tab === t ? "bg-primary/20 text-primary" : "bg-muted-foreground/10 text-muted-foreground/60"}`}>
                {(tab === t ? games : (t === "arena" ? data.arena : data.sandbox)).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : isError ? (
        <div className="text-center py-12 text-sm text-destructive font-mono uppercase tracking-widest">
          Failed to load leaderboard
        </div>
      ) : games.length === 0 ? (
        <EmptyState tab={tab} />
      ) : (
        <div className="grid gap-4">
          {games.map((game) => (
            <GameCard key={game.gameId} game={game} showKills={tab === "sandbox"} />
          ))}
        </div>
      )}
    </div>
  );
}
