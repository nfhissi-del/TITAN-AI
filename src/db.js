// التخزين الدائم: SQLite داخل Railway Volume
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data';
if (process.env.RAILWAY_ENVIRONMENT && !process.env.RAILWAY_VOLUME_MOUNT_PATH && !process.env.DATA_DIR) {
  console.warn('No volume attached: points will be lost on the next deploy.');
}
mkdirSync(dir, { recursive: true });

export const START_POINTS = 500;

export const db = new DatabaseSync(join(dir, 'titan.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT,
    name TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT ${START_POINTS},
    protected_until INTEGER NOT NULL DEFAULT 0,
    last_steal INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS seen (
    chat_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    PRIMARY KEY (chat_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY,
    welcome INTEGER NOT NULL DEFAULT 1,
    goodbye INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

const upsertUser = db.prepare(`
  INSERT INTO users (id, username, name) VALUES (?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET username = excluded.username, name = excluded.name
`);
const selectUser = db.prepare('SELECT * FROM users WHERE id = ?');

export function saveUser(from) {
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || 'لاعب';
  upsertUser.run(from.id, from.username ?? null, name);
  return selectUser.get(from.id);
}

export const getUser = (id) => selectUser.get(id);

export const findByUsername = (username) =>
  db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username);

export const addPoints = (id, amount) =>
  db.prepare('UPDATE users SET points = MAX(0, points + ?) WHERE id = ?').run(amount, id);

export const setProtection = (id, until) =>
  db.prepare('UPDATE users SET protected_until = ? WHERE id = ?').run(until, id);

export const setLastSteal = (id, time) =>
  db.prepare('UPDATE users SET last_steal = ? WHERE id = ?').run(time, id);

export const markSeen = (chatId, userId) =>
  db.prepare('INSERT OR IGNORE INTO seen (chat_id, user_id) VALUES (?, ?)').run(chatId, userId);

export const topUsers = (chatId) =>
  chatId
    ? db.prepare(`SELECT u.* FROM users u JOIN seen s ON s.user_id = u.id
        WHERE s.chat_id = ? ORDER BY u.points DESC, u.id LIMIT 10`).all(chatId)
    : db.prepare('SELECT * FROM users ORDER BY points DESC, id LIMIT 10').all();

export function chatSettings(id) {
  db.prepare('INSERT OR IGNORE INTO chats (id) VALUES (?)').run(id);
  return db.prepare('SELECT * FROM chats WHERE id = ?').get(id);
}

export function setChatSetting(id, column, enabled) {
  if (column !== 'welcome' && column !== 'goodbye') throw new Error('Unknown setting');
  chatSettings(id);
  db.prepare(`UPDATE chats SET ${column} = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
}

export const getMeta = (key) => db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value;
export const setMeta = (key, value) =>
  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, String(value));
