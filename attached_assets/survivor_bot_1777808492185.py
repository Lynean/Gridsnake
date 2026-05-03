"""
BOT 3 — SURVIVOR (Flood Fill Space Maximiser)
──────────────────────────────────────────────
Strategy:
  - On each tick, evaluates all 3 moves
  - Scores each by flood-filling reachable empty space from that position
  - Picks the move with most open space (avoids getting trapped)
  - Tiebreaks toward food
  - Very hard to kill; good at surviving long games

Run:
  python survivor_bot.py --endpoint wss://YOUR_ENDPOINT --token YOUR_TOKEN
"""

import sys
import asyncio
from collections import deque

sys.path.insert(0, ".")
from base_bot import (
    BaseSnakeBot, parse_args,
    get_head, get_direction, get_body_set, get_foods,
    next_head, direction_after_move,
)


class SurvivorBot(BaseSnakeBot):
    def __init__(self):
        super().__init__(name="SurvivorBot🛡️")

    def decide_move(self, state: dict) -> str:
        hx, hy = get_head(state)
        direction = get_direction(state)
        body_set = get_body_set(state)
        foods = get_foods(state)
        view_map = state.get("viewMap", [])
        food_set = set(foods)

        grid_w = state.get("gridWidth", 30)
        grid_h = state.get("gridHeight", 30)

        # Build full obstacle set
        obstacles = self._build_obstacles(view_map, hx, hy) | body_set

        best_move = "keep"
        best_score = -1

        for move in ("keep", "left", "right"):
            new_dir = direction_after_move(direction, move)
            nx, ny = next_head(hx, hy, new_dir)

            # Skip immediately fatal moves
            if (nx, ny) in obstacles:
                continue
            if not (0 <= nx < grid_w and 0 <= ny < grid_h):
                continue

            # Flood fill from (nx, ny) to count reachable space
            space = self._flood_fill(nx, ny, obstacles, grid_w, grid_h)

            # Bonus: if food is reachable, add small reward
            food_bonus = 5 if (nx, ny) in food_set else 0
            food_bonus += 2 if self._food_in_region(nx, ny, food_set, obstacles, grid_w, grid_h) else 0

            score = space + food_bonus
            print(f"  [SurvivorBot] move={move} space={space} food_bonus={food_bonus} score={score}")

            if score > best_score:
                best_score = score
                best_move = move

        return best_move

    def _build_obstacles(self, view_map, hx, hy) -> set:
        """Absolute coords of walls + all snake bodies from viewMap."""
        obs = set()
        if not view_map:
            return obs
        rows = len(view_map)
        cols = len(view_map[0]) if rows else 0
        offset_r = rows // 2
        offset_c = cols // 2
        for r, row in enumerate(view_map):
            for c, cell in enumerate(row):
                if cell in (1, 3, 4, 5):  # wall, myBody, otherHead, otherBody
                    abs_x = hx + (c - offset_c)
                    abs_y = hy + (r - offset_r)
                    obs.add((abs_x, abs_y))
        return obs

    def _flood_fill(self, start_x, start_y, obstacles, grid_w, grid_h) -> int:
        """BFS flood fill; returns number of reachable empty cells."""
        visited = set()
        queue = deque([(start_x, start_y)])
        visited.add((start_x, start_y))

        while queue:
            x, y = queue.popleft()
            for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                nx, ny = x + dx, y + dy
                if (nx, ny) not in visited and (nx, ny) not in obstacles:
                    if 0 <= nx < grid_w and 0 <= ny < grid_h:
                        visited.add((nx, ny))
                        queue.append((nx, ny))

        return len(visited)

    def _food_in_region(self, sx, sy, food_set, obstacles, grid_w, grid_h) -> bool:
        """Quick check: is any food reachable from (sx, sy)?"""
        visited = set()
        queue = deque([(sx, sy)])
        visited.add((sx, sy))
        limit = 50  # don't scan whole board just for tiebreak

        while queue and limit > 0:
            limit -= 1
            x, y = queue.popleft()
            if (x, y) in food_set:
                return True
            for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                nx, ny = x + dx, y + dy
                if (nx, ny) not in visited and (nx, ny) not in obstacles:
                    if 0 <= nx < grid_w and 0 <= ny < grid_h:
                        visited.add((nx, ny))
                        queue.append((nx, ny))
        return False


if __name__ == "__main__":
    args = parse_args()
    bot = SurvivorBot()
    asyncio.run(bot.run(args.endpoint, args.token))
