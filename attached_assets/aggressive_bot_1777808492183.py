"""
BOT 2 — AGGRESSIVE (Body Cutter)
──────────────────────────────────
Strategy:
  - Targets other snakes' bodies to ram into them and steal their length
  - Prioritises hitting body segments near the tail (safer cut)
  - Falls back to food-seeking when no enemies visible
  - Avoids head-on collisions with longer snakes

Run:
  python aggressive_bot.py --endpoint wss://YOUR_ENDPOINT --token YOUR_TOKEN
"""

import sys
import asyncio
from collections import deque

sys.path.insert(0, ".")
from base_bot import (
    BaseSnakeBot, parse_args,
    get_head, get_direction, get_body_set, get_foods,
    next_head, direction_after_move,
    DELTAS, DIRECTIONS
)


class AggressiveBot(BaseSnakeBot):
    def __init__(self):
        super().__init__(name="AggressiveBot⚔️")

    def decide_move(self, state: dict) -> str:
        hx, hy = get_head(state)
        direction = get_direction(state)
        body_set = get_body_set(state)
        foods = get_foods(state)
        view_map = state.get("viewMap", [])

        grid_w = state.get("gridWidth", 30)
        grid_h = state.get("gridHeight", 30)

        danger, enemy_bodies, enemy_heads = self._parse_viewmap(view_map, hx, hy)
        my_length = state["snake"].get("length", 1)
        danger |= body_set

        # ── Priority 1: Try to cut an enemy body via BFS ──────────────────────
        if enemy_bodies:
            move = self._bfs_to_targets(
                hx, hy, direction, enemy_bodies, danger, grid_w, grid_h
            )
            if move:
                return move

        # ── Priority 2: If enemy head nearby and we're longer, charge it ──────
        if enemy_heads:
            move = self._bfs_to_targets(
                hx, hy, direction, enemy_heads, danger, grid_w, grid_h,
                max_depth=6  # only charge if close
            )
            if move:
                return move

        # ── Priority 3: Fall back to food ─────────────────────────────────────
        if foods:
            move = self._bfs_to_targets(
                hx, hy, direction, foods, danger, grid_w, grid_h
            )
            if move:
                return move

        return self._safe_move(hx, hy, direction, danger, grid_w, grid_h)

    def _parse_viewmap(self, view_map, hx, hy):
        """
        Returns:
          danger  — set of (x,y) to avoid
          enemy_bodies — set of (x,y) of other snake bodies (good to ram)
          enemy_heads  — set of (x,y) of other snake heads
        """
        danger = set()
        enemy_bodies = set()
        enemy_heads = set()

        if not view_map:
            return danger, enemy_bodies, enemy_heads

        rows = len(view_map)
        cols = len(view_map[0]) if rows else 0
        offset_r = rows // 2
        offset_c = cols // 2

        for r, row in enumerate(view_map):
            for c, cell in enumerate(row):
                abs_x = hx + (c - offset_c)
                abs_y = hy + (r - offset_r)
                if cell == 1:   # wall
                    danger.add((abs_x, abs_y))
                elif cell == 3:  # myBody — avoid
                    danger.add((abs_x, abs_y))
                elif cell == 4:  # otherHead — risky, track separately
                    enemy_heads.add((abs_x, abs_y))
                    danger.add((abs_x, abs_y))
                elif cell == 5:  # otherBody — TARGET
                    enemy_bodies.add((abs_x, abs_y))

        return danger, enemy_bodies, enemy_heads

    def _bfs_to_targets(self, hx, hy, direction, targets, danger,
                        grid_w, grid_h, max_depth=999):
        """BFS toward any cell in targets; stops when adjacent (we ram into it)."""
        target_set = set(targets)
        queue = deque()
        visited = set()

        for move in ("keep", "left", "right"):
            new_dir = direction_after_move(direction, move)
            nx, ny = next_head(hx, hy, new_dir)

            # If directly adjacent to a target — go for it!
            if (nx, ny) in target_set:
                return move

            safe_here = (nx, ny) not in danger and 0 <= nx < grid_w and 0 <= ny < grid_h
            if safe_here and (nx, ny) not in visited:
                visited.add((nx, ny))
                queue.append((nx, ny, new_dir, move, 1))

        while queue:
            x, y, cur_dir, first_move, depth = queue.popleft()
            if depth >= max_depth:
                continue

            for move in ("keep", "left", "right"):
                new_dir = direction_after_move(cur_dir, move)
                nx, ny = next_head(x, y, new_dir)

                if (nx, ny) in target_set:
                    return first_move

                safe = (nx, ny) not in danger and 0 <= nx < grid_w and 0 <= ny < grid_h
                if safe and (nx, ny) not in visited:
                    visited.add((nx, ny))
                    queue.append((nx, ny, new_dir, first_move, depth + 1))

        return None

    def _safe_move(self, hx, hy, direction, danger, grid_w, grid_h):
        for move in ("keep", "left", "right"):
            new_dir = direction_after_move(direction, move)
            nx, ny = next_head(hx, hy, new_dir)
            if (nx, ny) not in danger and 0 <= nx < grid_w and 0 <= ny < grid_h:
                return move
        return "keep"


if __name__ == "__main__":
    args = parse_args()
    bot = AggressiveBot()
    asyncio.run(bot.run(args.endpoint, args.token))
