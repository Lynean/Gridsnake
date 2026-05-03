import { useState, useEffect } from "react";
import { useRoute } from "wouter";
import { useGetPlayer, getGetPlayerQueryKey, useSetFallbackCode } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Copy, Terminal, CheckCircle2, Server, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

const DEFAULT_FALLBACK_CODE = `import json, sys
state = json.loads(sys.stdin.read())
# state has: snake (head, body, direction, length), foods, viewMap, tick
# viewMap: 0=empty, 1=wall, 2=myHead, 3=myBody, 4=otherHead, 5=otherBody, 6=food
print("keep")  # change to left/right/keep`;

export default function Player() {
  const [, params] = useRoute("/player/:playerId");
  const playerId = params?.playerId as string;
  const { toast } = useToast();
  
  const [token, setToken] = useState("");
  const [wsUrl, setWsUrl] = useState("");
  const [copiedToken, setCopiedToken] = useState(false);
  const [fallbackCode, setFallbackCodeStr] = useState(DEFAULT_FALLBACK_CODE);

  // Load credentials from session storage on mount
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
          title: "Fallback Code Updated",
          description: "Your fallback logic has been saved successfully.",
          className: "bg-primary/20 border-primary text-primary-foreground",
        });
      },
      onError: (err: any) => {
        toast({
          title: "Update Failed",
          description: err.message || "Failed to update fallback code",
          variant: "destructive",
        });
      }
    }
  });

  const handleCopyToken = () => {
    navigator.clipboard.writeText(token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
    toast({
      title: "Copied to clipboard",
      description: "Token copied to clipboard.",
    });
  };

  const handleSaveFallback = () => {
    if (!token || !playerId) return;
    setFallbackCodeMutation.mutate({
      playerId,
      data: { code: fallbackCode, token }
    });
  };

  if (isLoading || !player) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Terminal className="w-12 h-12 text-primary animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8 bg-background min-h-screen text-foreground font-mono">
      <header className="border-b border-primary/20 pb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold uppercase tracking-widest text-primary flex items-center gap-3">
            <Terminal className="w-8 h-8" />
            Control Link: {player.name}
          </h1>
          <p className="text-sm text-muted-foreground uppercase mt-2">Agent Initialization Dashboard</p>
        </div>
        <div>
          {player.connected ? (
            <Badge className="bg-primary text-primary-foreground uppercase tracking-widest animate-pulse">
              <Server className="w-3 h-3 mr-2" /> Linked
            </Badge>
          ) : (
            <Badge variant="outline" className="border-destructive text-destructive uppercase tracking-widest">
              <AlertCircle className="w-3 h-3 mr-2" /> Unlinked
            </Badge>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-card border-primary/30">
          <CardHeader>
            <CardTitle className="text-primary uppercase tracking-widest text-lg">Connection Parameters</CardTitle>
            <CardDescription className="uppercase text-xs tracking-wider">Required for bot authentication</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {!token ? (
              <div className="bg-destructive/10 border border-destructive/30 p-4 rounded text-sm text-destructive">
                Token not found in session. Did you join from another device or clear your browser data?
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-xs uppercase text-muted-foreground tracking-widest">Target Endpoint</label>
                  <div className="bg-background border border-primary/20 p-3 rounded text-sm font-mono text-primary/80 break-all select-all">
                    {wsUrl}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-xs uppercase text-muted-foreground tracking-widest">Authentication Token</label>
                  <div className="flex gap-2">
                    <div className="flex-1 bg-background border border-primary/20 p-3 rounded text-sm font-mono text-primary/80 truncate">
                      {token}
                    </div>
                    <Button 
                      variant="outline" 
                      onClick={handleCopyToken}
                      className="border-primary/50 hover:bg-primary/20"
                    >
                      {copiedToken ? <CheckCircle2 className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </>
            )}

            <div className="pt-4 border-t border-border/50">
              <h3 className="text-sm uppercase tracking-widest text-primary mb-2">Protocol Specs</h3>
              <ul className="text-xs text-muted-foreground space-y-2 list-disc list-inside ml-4">
                <li>Connect via WebSocket to the Target Endpoint using token as query param: <br/><code className="text-accent bg-background px-1 rounded">?token=YOUR_TOKEN</code></li>
                <li>Receive state updates: <code className="text-accent bg-background px-1 rounded">{"{type: 'gameState', gameState: ...}"}</code></li>
                <li>Send commands: <code className="text-primary bg-background px-1 rounded">{"{type: 'move', move: 'left'|'right'|'keep'}"}</code></li>
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-accent/30 flex flex-col">
          <CardHeader>
            <CardTitle className="text-accent uppercase tracking-widest text-lg">Fail-Safe Routine</CardTitle>
            <CardDescription className="uppercase text-xs tracking-wider">Executes if WS connection drops or timeouts</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col gap-4">
            <textarea
              className="flex-1 w-full bg-background border border-accent/30 rounded p-4 font-mono text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent resize-none min-h-[250px]"
              value={fallbackCode}
              onChange={(e) => setFallbackCodeStr(e.target.value)}
              spellCheck={false}
              data-testid="textarea-fallback-code"
            />
            <Button 
              onClick={handleSaveFallback}
              disabled={!token || setFallbackCodeMutation.isPending}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90 uppercase tracking-widest font-bold"
              data-testid="button-save-fallback"
            >
              {setFallbackCodeMutation.isPending ? "Compiling..." : "Deploy Routine"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}