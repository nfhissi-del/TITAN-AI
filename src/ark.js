// لعبة البقاء فالجزيرة (مستوحاة من ARK): الشخصية والموارد والصنع والصيد والماكلة والموت
import { randomInt } from 'node:crypto';
import { db } from './db.js';
import { escapeHtml, normalize, formatDuration } from './util.js';
import { html } from './ui.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS ark_players (
    user_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    hp INTEGER NOT NULL DEFAULT 100,
    hunger INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    wood INTEGER NOT NULL DEFAULT 0,
    stone INTEGER NOT NULL DEFAULT 0,
    berry INTEGER NOT NULL DEFAULT 0,
    meat INTEGER NOT NULL DEFAULT 0,
    spear INTEGER NOT NULL DEFAULT 0,
    shield INTEGER NOT NULL DEFAULT 0,
    house INTEGER NOT NULL DEFAULT 0,
    trap INTEGER NOT NULL DEFAULT 0,
    hunger_at INTEGER NOT NULL,
    last_gather INTEGER NOT NULL DEFAULT 0,
    last_hunt INTEGER NOT NULL DEFAULT 0
  );
`);

const MINUTE = 60 * 1000;
const GATHER_WAIT = 5 * MINUTE;
const HUNT_WAIT = 2 * MINUTE;
// كل 6 دقايق: الجوع +1، وملي يوصل 100 الصحة -1
const HUNGER_STEP = 6 * MINUTE;

const RESOURCES = { wood: '🪵 خشب', stone: '🪨 حجر', berry: '🫐 توت', meat: '🍖 لحم' };

const CRAFTS = {
  spear: { name: '🔱 رمح', words: ['رمح'], cost: { wood: 10, stone: 5 }, effect: 'صيد أحسن وخطر أقل' },
  shield: { name: '🛡️ درع', words: ['درع'], cost: { wood: 15, stone: 10 }, effect: 'الجروح كتنقص بالنص' },
  house: { name: '🛖 دار', words: ['دار'], cost: { wood: 40, stone: 30 }, effect: 'غادي تخبي مواردك فالقتال' },
  trap: { name: '🪤 فخ', words: ['فخ'], cost: { wood: 20, stone: 10, berry: 5 }, effect: 'غادي يسهل ليك الترويض', many: true }
};

const FOOD = {
  meat: { words: ['لحم'], hunger: 30, hp: 15 },
  berry: { words: ['توت'], hunger: 10, hp: 5 }
};

const PREY = ['🦤 دودو', '🦎 ديلوفوصور', '🐗 خنزير بري', '🦕 باراسور', '🐊 تمساح صغير'];

export const level = (xp) => Math.floor(xp / 100) + 1;
const select = db.prepare('SELECT * FROM ark_players WHERE user_id = ?');

function save(p) {
  db.prepare(`UPDATE ark_players SET hp = ?, hunger = ?, xp = ?, wood = ?, stone = ?, berry = ?, meat = ?,
    spear = ?, shield = ?, house = ?, trap = ?, hunger_at = ?, last_gather = ?, last_hunt = ? WHERE user_id = ?`)
    .run(p.hp, p.hunger, p.xp, p.wood, p.stone, p.berry, p.meat,
      p.spear, p.shield, p.house, p.trap, p.hunger_at, p.last_gather, p.last_hunt, p.user_id);
}

// الموت: كترجع للحياة بنص الموارد، والمستوى والأغراض المصنوعة كيبقاو
function die(p) {
  for (const key of Object.keys(RESOURCES)) p[key] = Math.floor(p[key] / 2);
  p.hp = 100;
  p.hunger = 0;
  p.hunger_at = Date.now();
  return '💀 متتي! رجعتي للحياة فالشط، ولكن خسرتي نص الموارد.';
}

// الجوع كيتحسب من الوقت اللي داز، بلا مؤقتات، وهكا ما كيضيعش إلا طفا البوت
function passTime(p) {
  const steps = Math.floor((Date.now() - p.hunger_at) / HUNGER_STEP);
  if (steps <= 0) return null;
  p.hunger_at += steps * HUNGER_STEP;
  const starving = Math.max(0, steps - (100 - p.hunger));
  p.hunger = Math.min(100, p.hunger + steps);
  p.hp -= starving;
  return p.hp <= 0 ? die(p) : null;
}

const status = (p) => `❤️ ${p.hp}/100   🍗 الجوع ${p.hunger}/100`;
const resources = (p) => Object.entries(RESOURCES).map(([k, label]) => `${label}: ${p[k]}`).join('   ');

// كل أمر كيدوز من هنا: كنحسبو الجوع، كنخدمو الأمر، وكنسجلو
const play = (action) => (ctx, arg) => {
  const p = select.get(ctx.from.id);
  if (!p) return ctx.reply('🏝️ ما عندكش شخصية باقي. كتب:\n.بداية سميتك');
  const death = passTime(p);
  const text = action(p, arg);
  save(p);
  return ctx.reply([death, text].filter(Boolean).join('\n\n'), html);
};

export function start(ctx, arg) {
  const existing = select.get(ctx.from.id);
  if (existing) {
    return ctx.reply(`🏝️ عندك ديجا شخصية سميتها ${existing.name}. كتب .شخصيتي`);
  }
  const name = arg.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{M}\p{N} _-]{2,20}$/u.test(name) || !normalize(name)) {
    return ctx.reply('✏️ السمية خاصها تكون من 2 حتى 20 حرف، بلا رموز. مثال:\n.بداية صقر');
  }
  const added = db.prepare(
    'INSERT OR IGNORE INTO ark_players (user_id, name, name_key, hunger_at) VALUES (?, ?, ?, ?)'
  ).run(ctx.from.id, name, normalize(name), Date.now());
  if (!added.changes) return ctx.reply('❌ هاد السمية خداها شي واحد. ختار وحدة أخرى.');
  return ctx.reply(
    `🏝️ <b>${escapeHtml(name)}</b> فاق فجزيرة عامرة بالديناصورات، بلا والو! 🦖\n\n` +
    '❤️ 100/100   🍗 الجوع 0/100   ⭐ المستوى 1\n\nبدا بـ .جمع ومن بعد .صنع رمح', html);
}

export const profile = play((p) => {
  const items = Object.entries(CRAFTS)
    .filter(([id]) => p[id])
    .map(([id, c]) => (c.many ? `${c.name} ×${p[id]}` : c.name));
  return `🧍 <b>${escapeHtml(p.name)}</b>\n⭐ المستوى ${level(p.xp)} (${p.xp % 100}/100 XP)\n${status(p)}\n\n` +
    `${resources(p)}\n🎒 ${items.join('، ') || 'ما صنعتي والو باقي'}`;
});

export const gather = play((p) => {
  const wait = p.last_gather + GATHER_WAIT - Date.now();
  if (wait > 0) return `⏳ راك عيان. استنى ${formatDuration(wait)}.`;
  p.last_gather = Date.now();
  const found = { wood: randomInt(5, 11), stone: randomInt(3, 8), berry: randomInt(2, 7) };
  for (const [key, n] of Object.entries(found)) p[key] += n;
  return `🌴 جمعتي:\n${Object.entries(found).map(([k, n]) => `${RESOURCES[k]} +${n}`).join('\n')}\n\n${resources(p)}`;
});

const costText = (cost) => Object.entries(cost).map(([k, n]) => `${RESOURCES[k]} ${n}`).join(' + ');

export const craft = play((p, arg) => {
  const word = normalize(arg);
  const found = Object.entries(CRAFTS).find(([, c]) => c.words.some((w) => normalize(w) === word));
  if (!found) {
    const list = Object.values(CRAFTS)
      .map((c) => `${c.name}: ${costText(c.cost)}\n   ↳ ${c.effect}`).join('\n');
    return `🔨 <b>شنو تقدر تصنع</b>\n\n${list}\n\nمثال: .صنع رمح`;
  }
  const [id, item] = found;
  if (!item.many && p[id]) return `✅ عندك ${item.name} ديجا.`;
  const missing = Object.entries(item.cost)
    .filter(([k, n]) => p[k] < n)
    .map(([k, n]) => `${RESOURCES[k]} ${n - p[k]}`);
  if (missing.length) return `❌ خاصك باقي: ${missing.join('، ')}\nكتب .جمع`;
  for (const [k, n] of Object.entries(item.cost)) p[k] -= n;
  p[id] += 1;
  return `🔨 صنعتي ${item.name}!\n${item.effect}\n\n${resources(p)}`;
});

export const hunt = play((p) => {
  const wait = p.last_hunt + HUNT_WAIT - Date.now();
  if (wait > 0) return `⏳ الفريسة هربات. استنى ${formatDuration(wait)}.`;
  p.last_hunt = Date.now();

  const prey = PREY[randomInt(PREY.length)];
  const meat = randomInt(1, 4) + (p.spear ? 2 : 0);
  const xp = randomInt(15, 31);
  const before = level(p.xp);
  p.meat += meat;
  p.xp += xp;
  const lines = [`🏹 صيدتي ${prey}!`, `🍖 +${meat} لحم   ⭐ +${xp} XP`];
  if (level(p.xp) > before) lines.push(`🎉 طلعتي للمستوى ${level(p.xp)}!`);

  if (randomInt(100) < (p.spear ? 25 : 50)) {
    const hit = randomInt(10, 31);
    const damage = p.shield ? Math.ceil(hit / 2) : hit;
    p.hp -= damage;
    lines.push(`🩸 تجرحتي! -${damage} صحة`);
    // الموت كيجي من بعد الصيد، وداكشي علاش نص اللحم الجديد حتى هو كيمشي
    if (p.hp <= 0) lines.push(die(p));
  }
  return `${lines.join('\n')}\n\n${status(p)}`;
});

export const eat = play((p, arg) => {
  const word = normalize(arg);
  const chosen = Object.keys(FOOD).find((k) => FOOD[k].words.some((w) => normalize(w) === word));
  if (word && !chosen) return '🍽️ كتب: .كل ولا .كل لحم ولا .كل توت';
  const key = chosen ?? (p.meat ? 'meat' : 'berry');
  if (!p[key]) return `❌ ما عندكش ${RESOURCES[key]}. كتب .جمع ولا .صيد`;
  if (p.hunger === 0 && p.hp === 100) return '😌 راك شبعان وصحتك كاملة.';

  const food = FOOD[key];
  const hunger = Math.min(p.hunger, food.hunger);
  const hp = Math.min(100 - p.hp, food.hp);
  p[key] -= 1;
  p.hunger -= hunger;
  p.hp += hp;
  return `😋 كليتي ${RESOURCES[key]}\n🍗 الجوع -${hunger}   ❤️ الصحة +${hp}\n\n${status(p)}`;
});
