import { useEffect, useRef, useState } from "react";
import { useRoute } from "wouter";
import { 
  useGetGame, 
  getGetGameQueryKey,
  useGetGameState,
  useGetGameRankings,
  useStartGame
} from "@workspace/api-client-react";
import { JoinGameDialog } from "@/components/join-game-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Play, Users, Skull, Trophy, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { drawGame, type GameStateForCanvas } from "@/lib/draw-game";

export default function Game() {
  const [, params] = useRoute("/game/:gameId");
  const gameId = params?.gameId;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const { data: game, isLoading: isLoadingGame } = useGetGame(gameId as string, {
    query: {
      enabled: !!gameId,
      queryKey: getGetGameQueryKey(gameId as string),
      refetchInterval: (query) => {
        const data = query.state.data;
        return data?.status === 'lobby' ? 2000 : false;
      }
    }
  });

  const { data: gameState } = useGetGameState(gameId as string, {
    query: {
      enabled: !!gameId && game?.status === 'running',
      refetchInterval: game?.tickDuration || 200,
    }
  });

  const { data: rankings } = useGetGameRankings(gameId as string, {
    query: {
      enabled: !!gameId,
      refetchInterval: game?.status === 'running' ? 1000 : 5000,
    }
  });

  const startGame = useStartGame();

  const handleStartGame = () => {
    if (gameId) {
      startGame.mutate({ gameId });
    }
  };

  // Canvas rendering effect
  useEffect(() => {
    if (!canvasRef.current || !game) return;

    const overlayText =
      game.status !== "running"
        ? game.status === "lobby"
          ? "AWAITING INITIALIZATION"
          : "SIMULATION TERMINATED"
        : undefined;

    const gs: GameStateForCanvas = gameState
      ? (gameState as unknown as GameStateForCanvas)
      : {
          tick: 0,
          status: game.status,
          snakes: [],
          foods: [],
          gridWidth: game.gridWidth,
          gridHeight: game.gridHeight,
        };

    drawGame(canvasRef.current, gs, { overlayText });
  }, [game, gameState]);

  if (isLoadingGame || !game) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="h-screen w-full flex flex-col md:flex-row overflow-hidden bg-background">
      {/* Main Arena Area */}
      <div className="flex-1 flex flex-col p-4 gap-4 relative">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-primary tracking-widest uppercase">{game.name}</h1>
            <div className="flex gap-2 text-sm text-muted-foreground">
              <span className="uppercase">Tick: {gameState?.tick || game.currentTick || 0}</span>
              <span>•</span>
              <span className="uppercase">Size: {game.gridWidth}x{game.gridHeight}</span>
            </div>
          </div>
          
          <div className="flex gap-2">
            {game.status === 'lobby' && (
              <>
                <JoinGameDialog gameId={game.id}>
                  <Button variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
                    <Users className="w-4 h-4 mr-2" />
                    JOIN ARENA
                  </Button>
                </JoinGameDialog>
                <Button 
                  onClick={handleStartGame}
                  disabled={startGame.isPending || game.playerCount === 0}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-widest"
                >
                  {startGame.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                  START SIMULATION
                </Button>
              </>
            )}
            {game.status === 'finished' && (
              <Badge variant="destructive" className="px-4 py-1 text-sm font-bold uppercase tracking-widest">
                Terminated
              </Badge>
            )}
            {game.status === 'running' && (
              <Badge className="bg-primary px-4 py-1 text-sm font-bold uppercase tracking-widest animate-pulse">
                Active
              </Badge>
            )}
          </div>
        </header>

        {/* Canvas Container */}
        <div className="flex-1 flex items-center justify-center border border-primary/20 bg-black relative rounded overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <canvas 
              ref={canvasRef} 
              className="w-full h-full max-h-full max-w-full object-contain"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
        </div>
      </div>

      {/* Rankings Sidebar */}
      <div className="w-full md:w-80 lg:w-96 border-l border-primary/20 bg-card/50 flex flex-col p-4 gap-4 overflow-y-auto">
        <div className="flex items-center gap-2 text-accent border-b border-accent/20 pb-2">
          <Trophy className="w-5 h-5" />
          <h2 className="font-bold tracking-widest uppercase">Leaderboard</h2>
        </div>
        
        {(!rankings || rankings.length === 0) ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2 opacity-50">
            <AlertTriangle className="w-8 h-8" />
            <span className="text-sm uppercase tracking-widest">No entries found</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <AnimatePresence>
              {rankings.map((entry, index) => (
                <motion.div
                  key={entry.playerId}
                  layout
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.3 }}
                >
                  <Card className={`border ${index < 3 ? 'border-primary/50 bg-primary/5' : 'border-border/50 bg-card/30'} ${!entry.alive ? 'opacity-60 grayscale' : ''}`}>
                    <CardContent className="p-3 flex items-center gap-3">
                      <div className="w-6 h-6 rounded flex items-center justify-center bg-background border border-primary/30 font-bold text-xs text-primary">
                        {entry.rank}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {gameState && gameState.snakes.find(s => s.playerId === entry.playerId) && (
                            <div 
                              className="w-2 h-2 rounded-full shadow-[0_0_5px_currentColor]" 
                              style={{ 
                                backgroundColor: gameState.snakes.find(s => s.playerId === entry.playerId)?.color,
                                color: gameState.snakes.find(s => s.playerId === entry.playerId)?.color
                              }} 
                            />
                          )}
                          <span className="font-bold truncate uppercase tracking-wider text-sm">{entry.playerName}</span>
                        </div>
                        <div className="flex gap-3 text-xs text-muted-foreground mt-1">
                          <span>LEN: {entry.snakeLength}</span>
                          <span>KILLS: {entry.kills}</span>
                        </div>
                      </div>
                      
                      {!entry.alive && (
                        <Skull className="w-4 h-4 text-destructive" />
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}