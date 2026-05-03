import { useListGames, useCreateGame, getListGamesQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Loader2, Plus, Terminal, Users, Clock, Grid3x3 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { JoinGameDialog } from "@/components/join-game-dialog";
import { motion } from "framer-motion";

export default function Home() {
  const [newGameName, setNewGameName] = useState("");
  const queryClient = useQueryClient();
  
  const { data: games, isLoading } = useListGames({
    query: {
      refetchInterval: 2000, // Poll every 2s
    }
  });

  const createGame = useCreateGame({
    mutation: {
      onSuccess: () => {
        setNewGameName("");
        queryClient.invalidateQueries({ queryKey: getListGamesQueryKey() });
      }
    }
  });

  const handleCreateGame = () => {
    if (!newGameName.trim()) return;
    createGame.mutate({
      data: {
        name: newGameName,
        gridWidth: 40,
        gridHeight: 40,
        tickDuration: 300,
        foodCount: 15
      }
    });
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <header className="border-b border-primary/20 pb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Terminal className="w-8 h-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold uppercase tracking-widest text-primary glow-text">GridSnake</h1>
            <p className="text-sm text-muted-foreground uppercase tracking-widest">Algorithmic Combat Arena</p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <h2 className="text-xl font-bold uppercase tracking-widest border-l-4 border-primary pl-3">Active Arenas</h2>
          
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : games?.length === 0 ? (
            <div className="border border-dashed border-muted p-12 text-center text-muted-foreground bg-card/30">
              <p className="uppercase tracking-widest">No active games found.</p>
              <p className="text-sm opacity-70">Initialize a new instance to begin.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {games?.map((game) => (
                <motion.div 
                  key={game.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Card className="bg-card/50 border-primary/20 hover:border-primary/50 transition-colors">
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <CardTitle className="text-lg font-bold truncate pr-2 text-foreground">{game.name}</CardTitle>
                        <Badge variant={game.status === 'running' ? 'default' : game.status === 'lobby' ? 'outline' : 'secondary'}
                               className={game.status === 'running' ? 'bg-primary text-primary-foreground animate-pulse' : ''}>
                          {game.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex gap-4 text-xs text-muted-foreground mb-4">
                        <div className="flex items-center gap-1"><Users className="w-3 h-3"/> {game.playerCount}</div>
                        <div className="flex items-center gap-1"><Grid3x3 className="w-3 h-3"/> {game.gridWidth}x{game.gridHeight}</div>
                        <div className="flex items-center gap-1"><Clock className="w-3 h-3"/> {game.tickDuration}ms</div>
                      </div>
                      
                      <div className="flex gap-2">
                        <Link href={`/game/${game.id}`} className="flex-1">
                          <Button variant="outline" className="w-full border-primary/30 hover:bg-primary/10 hover:text-primary">
                            Spectate
                          </Button>
                        </Link>
                        {(game.status === 'lobby' || game.status === 'running') && (
                          <JoinGameDialog gameId={game.id}>
                            <Button className="flex-1 bg-primary text-primary-foreground hover:bg-primary/80">
                              Join
                            </Button>
                          </JoinGameDialog>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-xl font-bold uppercase tracking-widest border-l-4 border-accent pl-3 text-accent">Initialize</h2>
          <Card className="bg-card/50 border-accent/20">
            <CardContent className="pt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="gameName" className="text-xs uppercase text-muted-foreground">Instance Name</Label>
                <Input 
                  id="gameName" 
                  placeholder="e.g. Tournament_01" 
                  value={newGameName}
                  onChange={(e) => setNewGameName(e.target.value)}
                  className="bg-background border-accent/30 focus-visible:ring-accent"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateGame();
                  }}
                />
              </div>
              <Button 
                onClick={handleCreateGame} 
                disabled={!newGameName.trim() || createGame.isPending}
                className="w-full bg-accent text-accent-foreground hover:bg-accent/80 font-bold uppercase tracking-wider"
              >
                {createGame.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                Create Instance
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}