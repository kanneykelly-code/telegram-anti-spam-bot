"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDb = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const env_1 = require("../config/env");
let dbInstance = null;
const ensureDatabaseDirectory = (databasePath) => {
    const fullPath = node_path_1.default.resolve(databasePath);
    const directory = node_path_1.default.dirname(fullPath);
    node_fs_1.default.mkdirSync(directory, { recursive: true });
};
const applyPragmas = (db) => {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("synchronous = NORMAL");
};
const createTables = (db) => {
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
const getDb = () => {
    if (dbInstance) {
        return dbInstance;
    }
    ensureDatabaseDirectory(env_1.env.DATABASE_PATH);
    const db = new better_sqlite3_1.default(env_1.env.DATABASE_PATH);
    applyPragmas(db);
    createTables(db);
    dbInstance = db;
    return dbInstance;
};
exports.getDb = getDb;
