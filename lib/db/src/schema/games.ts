import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

export const gamesTable = pgTable("games", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status").notNull().default("lobby"),
  gameType: text("game_type").notNull().default("arena"),
  gridWidth: integer("grid_width").notNull().default(40),
  gridHeight: integer("grid_height").notNull().default(40),
  tickDuration: integer("tick_duration").notNull().default(300),
  foodCount: integer("food_count").notNull().default(10),
  currentTick: integer("current_tick").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Game = typeof gamesTable.$inferSelect;
export type InsertGame = typeof gamesTable.$inferInsert;
