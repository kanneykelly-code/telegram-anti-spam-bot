import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";

export type SqliteDatabase = Database.Database;

let dbInstance: SqliteDatabase | null = null;

const ensureDatabaseDirectory = (databasePath: string): void => {
  const fullPath = path.resolve(databasePath);
  const directory = path.dirname(fullPath);
  fs.mkdirSync(directory, { recursive: true });
};

const applyPragmas = (db: SqliteDatabase): void => {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("synchronous = NORMAL");
};

const createTables = (db: SqliteDatabase): void => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_reputation (
      user_id INTEGER PRIMARY KEY,
      score INTEGER NOT NULL DEFAULT 0,
      trust_level TEXT NOT NULL DEFAULT 'neutral',
      last_decay_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moderation_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      message_id INTEGER,
      risk_label TEXT NOT NULL,
      confidence REAL NOT NULL,
      action_taken TEXT NOT NULL,
      reasons_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_moderation_events_user_id
      ON moderation_events(user_id);

    CREATE INDEX IF NOT EXISTS idx_moderation_events_created_at
      ON moderation_events(created_at);
  `);
};

export const getDb = (): SqliteDatabase => {
  if (dbInstance) {
    return dbInstance;
  }

  ensureDatabaseDirectory(env.DATABASE_PATH);
  const db = new Database(env.DATABASE_PATH);
  applyPragmas(db);
  createTables(db);
  dbInstance = db;

  return dbInstance;
};
