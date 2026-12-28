// جداول الأنظمة الجديدة فنفس قاعدة البيانات، والنقاط كتبقى فـ users.points
import { db, getUser, addPoints } from './db.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS characters (
    user_id INTEGER PRIMARY KEY,
    name TEXT,
    class TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    house INTEGER NOT NULL DEFAULT 1,
    last_explore INTEGER NOT NULL DEFAULT 0,
    pending_event TEXT,
    name_prompt INTEGER
  );
  CREATE TABLE IF NOT EXISTS inventory (
    user_id INTEGER NOT NULL,
    item TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, item)
  );
  CREATE TABLE IF NOT EXISTS daily (
    user_id INTEGER NOT NULL,
    day TEXT NOT NULL,
    key TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day, key)
  );
  CREATE TABLE IF NOT EXISTS detective_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    starter INTEGER NOT NULL,
    data TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created INTEGER NOT NULL,
    vote_ends INTEGER,
    winners INTEGER,
    voters INTEGER
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_case
    ON detective_cases (chat_id) WHERE status IN ('open', 'voting');
  CREATE TABLE IF NOT EXISTS detective_found (
    case_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    clue INTEGER NOT NULL,
    PRIMARY KEY (case_id, user_id, clue)
  );
  CREATE TABLE IF NOT EXISTS detective_votes (
    case_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    suspect INTEGER NOT NULL,
    PRIMARY KEY (case_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS cards (
    user_id INTEGER NOT NULL,
    card TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, card)
  );
  CREATE TABLE IF NOT EXISTS draws (user_id INTEGER PRIMARY KEY, last_free INTEGER NOT NULL);
`);

export const get = (sql, ...args) => db.prepare(sql).get(...args);
export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);

// كترجع false إلا ما كانش الرصيد كافي
export function spend(userId, amount) {
  if (getUser(userId).points < amount) return false;
  addPoints(userId, -amount);
  return true;
}

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date());

export const count = (userId, key) =>
  get('SELECT n FROM daily WHERE user_id = ? AND day = ? AND key = ?', userId, today(), key)?.n ?? 0;

export const track = (userId, key) =>
  run(`INSERT INTO daily (user_id, day, key, n) VALUES (?, ?, ?, 1)
       ON CONFLICT DO UPDATE SET n = n + 1`, userId, today(), key);

export const addItem = (userId, item) =>
  run('INSERT INTO inventory (user_id, item) VALUES (?, ?) ON CONFLICT DO UPDATE SET qty = qty + 1', userId, item);

export const itemQty = (userId, item) =>
  get('SELECT qty FROM inventory WHERE user_id = ? AND item = ?', userId, item)?.qty ?? 0;

export const addXp = (userId, xp) => run('UPDATE characters SET xp = xp + ? WHERE user_id = ?', xp, userId);
