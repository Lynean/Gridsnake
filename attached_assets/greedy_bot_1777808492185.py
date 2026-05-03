"""
BOT 1 — GREEDY (BFS Food Chaser)
─────────────────────────────────
Strategy:
  - Uses BFS to find the shortest path to the nearest food
  - Falls back to "keep" if all paths are blocked
  - Avoids walls, own body, and other snakes using the viewMap

Run:
  python greedy_bot.py --endpoint wss://YOUR_ENDPOINT --token YOUR_TOKEN
"""

import sys
import asyncio
import argparse
from collections import deque

sys.path.insert(0, ".")
from base_bot import (
    BaseSnakeBot, parse_args,
    get_head, get_direction, get_body_set, get_foods,
    next_head, direction_after_move, turn_left, turn_right,
    DELTAS, DIRECTIONS
)


class GreedyBot(BaseSnakeBot):
    def __init__(self):
        super().__init__(name="GreedyBot🍎")

    def decide_move(self, state: dict) -> str:
        hx, hy = get_head(state)
        direction = get_direction(state)
        body_set = get_body_set(state)
        foods = get_foods(state)
        view_map = state.get("viewMap", [])

        grid_w = state.get("gridWidth", 30)
        grid_h = state.get("gridHeight", 30)

        # Build danger set from viewMap (walls + other snakes + own body)
        danger = self._danger_set(view_map, hx, hy)
        danger |= body_set  # also avoid own body

        if not foods:
            return self._safe_move(hx, hy, direction, danger, grid_w, grid_h)

        # BFS to nearest food
        best_move = self._bfs_to_nearest_food(
            hx, hy, direction, foods, danger, grid_w, grid_h
        )
        return best_move or self._safe_move(hx, hy, direction, danger, grid_w, grid_h)

    def _danger_set(self, view_map, hx, hy):
        """Convert viewMap to absolute coordinates of dangerous cells."""
        danger = set()
        if not view_map:
            return danger
        rows = len(view_map)
        cols = len(view_map[0]) if rows else 0
        offset_r = rows // 2
        offset_c = cols // 2
        for r, row in enumerate(view_map):
            for c, cell in enumerate(row):
                if cell in (1, 3, 4, 5):  # wall, myBody, otherHead, otherBody
                    abs_x = hx + (c - offset_c)
                    abs_y = hy + (r - offset_r)
                    danger.add((abs_x, abs_y))
        return danger

    def _bfs_to_nearest_food(self, hx, hy, direction, foods, danger, grid_w, grid_h):
        """BFS from head to nearest food; returns first move ('left','right','keep')."""
        food_set = set(foods)
        # State: (x, y, current_direction)
        queue = deque()
        visited = set()

        for move in ("keep", "left", "right"):
            new_dir = direction_after_move(direction, move)
            nx, ny = next_head(hx, hy, new_dir)
            if (nx, ny) not in danger and 0 <= nx < grid_w and 0 <= ny < grid_h:
                queue.append((nx, ny, new_dir, move))
                visited.add((nx, ny))

        while queue:
            x, y, cur_dir, first_move = queue.popleft()
            if (x, y) in food_set:
                return first_move

            for move in ("keep", "left", "right"):
                new_dir = direction_after_move(cur_dir, move)
                nx, ny = next_head(x, y, new_dir)
                if (nx, ny) not in visited and (nx, ny) not in danger:
                    if 0 <= nx < grid_w and 0 <= ny < grid_h:
                        visited.add((nx, ny))
                        queue.append((nx, ny, new_dir, first_move))

        return None  # No path found

    def _safe_move(self, hx, hy, direction, danger, grid_w, grid_h):
        """Pick any safe move; prefer 'keep'."""
        for move in ("keep", "left", "right"):
            new_dir = direction_after_move(direction, move)
            nx, ny = next_head(hx, hy, new_dir)
            if (nx, ny) not in danger and 0 <= nx < grid_w and 0 <= ny < grid_h:
                return move
        return "keep"  # Nowhere to go — accept fate


if __name__ == "__main__":
    args = parse_args()
    bot = GreedyBot()
    asyncio.run(bot.run(args.endpoint, args.token))
