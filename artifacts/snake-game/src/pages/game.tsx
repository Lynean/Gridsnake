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
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    // Set actual size in memory (scaled to account for extra pixel density)
    const rect = canvas.parentElement?.getBoundingClientRect();
    if (!rect) return;
    
    // Maintain square aspect ratio based on grid
    const size = Math.min(rect.width, rect.height || rect.width);
    
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    
    // Normalize coordinate system to use css pixels
    ctx.scale(dpr, dpr);
    
    const width = size;
    const height = size;
    
    const cellW = width / game.gridWidth;
    const cellH = height / game.gridHeight;

    // Draw background
    ctx.fillStyle = "#0a0a0a"; // background color
    ctx.fillRect(0, 0, width, height);

    // Draw grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= game.gridWidth; x++) {
      ctx.moveTo(x * cellW, 0);
      ctx.lineTo(x * cellW, height);
    }
    for (let y = 0; y <= game.gridHeight; y++) {
      ctx.moveTo(0, y * cellH);
      ctx.lineTo(width, y * cellH);
    }
    ctx.stroke();

    // If we have game state, draw it
    if (gameState) {
      // Draw foods
      gameState.foods.forEach(food => {
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(
          food.x * cellW + cellW/2, 
          food.y * cellH + cellH/2, 
          Math.min(cellW, cellH) * 0.4, 
          0, 
          Math.PI * 2
        );
        ctx.fill();
        ctx.shadowBlur = 0; // reset
      });

      // Draw snakes
      gameState.snakes.forEach(snake => {
        if (!snake.alive) return;
        
        ctx.fillStyle = snake.color;
        
        // Draw body
        snake.body.forEach((segment, i) => {
          const isHead = i === 0;
          
          if (isHead) {
            ctx.fillStyle = snake.color;
            // make head brighter
            ctx.shadowColor = snake.color;
            ctx.shadowBlur = 10;
          } else {
            ctx.fillStyle = `${snake.color}CC`; // slight transparency
            ctx.shadowBlur = 0;
          }
          
          ctx.fillRect(
            segment.x * cellW + 1, 
            segment.y * cellH + 1, 
            cellW - 2, 
            cellH - 2
          );
          
          if (isHead) {
            ctx.shadowBlur = 0; // reset
            
            // Draw eyes based on direction
            ctx.fillStyle = "#000000";
            const eyeSize = Math.max(2, Math.min(cellW, cellH) * 0.15);
            
            // Simple eye positioning
            ctx.beginPath();
            if (snake.direction === 'up' || snake.direction === 'down') {
              ctx.arc(segment.x * cellW + cellW * 0.3, segment.y * cellH + cellH/2, eyeSize, 0, Math.PI * 2);
              ctx.arc(segment.x * cellW + cellW * 0.7, segment.y * cellH + cellH/2, eyeSize, 0, Math.PI * 2);
            } else {
              ctx.arc(segment.x * cellW + cellW/2, segment.y * cellH + cellH * 0.3, eyeSize, 0, Math.PI * 2);
              ctx.arc(segment.x * cellW + cellW/2, segment.y * cellH + cellH * 0.7, eyeSize, 0, Math.PI * 2);
            }
            ctx.fill();
          }
        });
      });
    }

    // Overlays for Lobby / Finished
    if (game.status !== 'running') {
      ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
      ctx.fillRect(0, 0, width, height);
      
      ctx.fillStyle = "#00ffff"; // primary
      ctx.font = "bold 36px 'Space Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "#00ffff";
      ctx.shadowBlur = 10;
      ctx.fillText(
        game.status === 'lobby' ? "AWAITING INITIALIZATION" : "SIMULATION TERMINATED", 
        width/2, 
        height/2
      );
      ctx.shadowBlur = 0;
    }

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