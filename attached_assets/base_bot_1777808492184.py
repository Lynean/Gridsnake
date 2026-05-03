"""Shared infrastructure for all snake bots."""

import argparse
import json
import asyncio

DIRECTIONS = ["up", "down", "left", "right"]

# Absolute movement deltas (screen coords: y increases downward)
DELTAS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}

# Relative turn tables
_TURN_LEFT  = {"up": "left",  "left": "down",  "down": "right", "right": "up"}
_TURN_RIGHT = {"up": "right", "right": "down", "down": "left",  "left": "up"}


def turn_left(direction: str) -> str:
    return _TURN_LEFT[direction]

def turn_right(direction: str) -> str:
    return _TURN_RIGHT[direction]

def direction_after_move(direction: str, move: str) -> str:
    if move == "left":  return turn_left(direction)
    if move == "right": return turn_right(direction)
    return direction

def next_head(x: int, y: int, direction: str):
    dx, dy = DELTAS[direction]
    return x + dx, y + dy

def get_my_snake(state: dict, player_id: str) -> dict | None:
    for s in state["snakes"]:
        if s["playerId"] == player_id:
            return s
    return None

def get_head(snake: dict):
    return snake["head"]["x"], snake["head"]["y"]

def get_direction(snake: dict) -> str:
    return snake["direction"]

def get_body_set(snake: dict) -> set:
    return {(s["x"], s["y"]) for s in snake["body"]}

def get_foods(state: dict) -> list:
    return [(f["x"], f["y"]) for f in state.get("foods", [])]

def all_obstacles(state: dict, my_player_id: str) -> set:
    """All body cells to avoid: own body[1:] + full bodies of all other alive snakes."""
    obs = set()
    for snake in state["snakes"]:
        if not snake.get("alive", True):
            continue
        body = snake["body"]
        if snake["playerId"] == my_player_id:
            for seg in body[1:]:   # skip head (current position)
                obs.add((seg["x"], seg["y"]))
        else:
            for seg in body:
                obs.add((seg["x"], seg["y"]))
    return obs


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--endpoint", required=True,
                   help="WebSocket URL — with or without token, e.g. wss://host/api/ws?token=XXX")
    p.add_argument("--token", default=None,
                   help="Auth token (optional if already in --endpoint as ?token=...)")
    args = p.parse_args()
    # Allow passing the full URL (token embedded) without --token
    if args.token is None and "token=" not in args.endpoint:
        p.error("--token is required when the endpoint URL does not contain ?token=")
    return args


class BaseSnakeBot:
    def __init__(self, name: str = "SnakeBot"):
        self.name = name
        self.player_id: str | None = None

    def decide_move(self, state: dict) -> str:
        raise NotImplementedError

    async def _connect_once(self, uri: str):
        import websockets  # noqa: PLC0415
        async with websockets.connect(uri) as ws:
            first = json.loads(await ws.recv())
            self.player_id = first.get("playerId")
            print(f"[{self.name}] Connected as player {self.player_id}")
            if "gameState" in first:
                action = self.decide_move(first["gameState"])
                await ws.send(json.dumps({"type": "move", "move": action}))
            async for raw in ws:
                msg = json.loads(raw)
                if "gameState" in msg:
                    action = self.decide_move(msg["gameState"])
                    await ws.send(json.dumps({"type": "move", "move": action}))

    async def run(self, endpoint: str, token: str | None = None):
        import websockets  # noqa: PLC0415
        uri = endpoint if (token is None or "token=" in endpoint) else f"{endpoint}?token={token}"
        delay = 2
        while True:
            try:
                print(f"[{self.name}] Connecting...")
                await self._connect_once(uri)
                print(f"[{self.name}] Connection closed — reconnecting in {delay}s")
            except (websockets.exceptions.WebSocketException, OSError) as e:
                print(f"[{self.name}] {type(e).__name__}: {e} — retrying in {delay}s")
            await asyncio.sleep(delay)
