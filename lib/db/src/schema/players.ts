import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

export const playersTable = pgTable("players", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  gameId: text("game_id").notNull(),
  token: text("token").notNull().unique(),
  fallbackCode: text("fallback_code"),
  color: text("color").notNull().default("#00ff41"),
  kills: integer("kills").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Player = typeof playersTable.$inferSelect;
export type InsertPlayer = typeof playersTable.$inferInsert;
