import { useState } from "react";
import { useLocation } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useJoinGame } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export function JoinGameDialog({ gameId, children }: { gameId: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const joinGame = useJoinGame();

  const handleJoin = () => {
    if (!playerName.trim()) return;
    
    joinGame.mutate(
      { data: { gameId, playerName } },
      {
        onSuccess: (data) => {
          setOpen(false);
          // Store token in sessionStorage for this player so we can use it on the player page
          sessionStorage.setItem(`player_token_${data.player.id}`, data.token);
          sessionStorage.setItem(`player_ws_${data.player.id}`, data.wsUrl);
          setLocation(`/player/${data.player.id}`);
        },
        onError: (err: any) => {
          toast({
            title: "Failed to join game",
            description: err.message || "An error occurred",
            variant: "destructive",
          });
        }
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md border-primary/50 bg-card/90 backdrop-blur-md text-foreground">
        <DialogHeader>
          <DialogTitle className="text-primary font-mono uppercase tracking-widest">Connect to Game</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="playerName" className="text-muted-foreground text-xs uppercase">Bot Name</Label>
            <Input
              id="playerName"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g. SNK_9000"
              className="font-mono bg-background border-primary/30 focus-visible:ring-primary"
              data-testid="input-player-name"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleJoin();
              }}
            />
          </div>
          <Button 
            onClick={handleJoin} 
            disabled={!playerName.trim() || joinGame.isPending}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold uppercase tracking-wider"
            data-testid="button-submit-join"
          >
            {joinGame.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Initialize Connection
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}