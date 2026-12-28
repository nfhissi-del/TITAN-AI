// TITAN COLLECTION: بطاقات شخصيات خيالية
import { randomInt } from 'node:crypto';
import { getUser } from './db.js';
import { get, all, run, spend, track } from './store.js';
import { formatDuration } from './util.js';
import { button, keyboard, send, edit, alert } from './ui.js';

const FREE_EVERY = 4 * 60 * 60 * 1000;
export const PRICE = 100;

// [السمية، الاحتمال من 100، البطاقات]
export const RARITIES = {
  common: ['⚪ عادية', 60, ['🐣 فرفور', '🐸 ضفدوش', '🦔 شوكي', '🐌 بطيئو', '🧹 عمي كنّاس', '🍞 خباز الغيم']],
  rare: ['🔵 نادرة', 25, ['🦊 ثعلب الفنار', '🧜 حورية السد', '🤖 روبو-أتاي', '🦉 بومة الخزانة', '🥷 ظل الزنقة']],
  epic: ['🟣 ملحمية', 10, ['🐺 ذيب الثلج', '🧞 جني المصباح', '🦅 صقر الأطلس', '⚔️ سيافة الرمل']],
  legendary: ['🟡 أسطورية', 4, ['🐉 تنين توبقال', '🧙 شيخ النجوم', '🦁 أسد البرق']],
  mythic: ['🔴 أسطورية فائقة', 1, ['👑 TITAN الأعظم', '🌌 حارسة المجرة']]
};

const mine = (uid) => new Map(all('SELECT card, qty FROM cards WHERE user_id = ?', uid).map((r) => [r.card, r.qty]));
const data = (uid, ...parts) => ['c', uid, ...parts].join(':');

export function rollRarity(roll = randomInt(100)) {
  for (const [id, [, chance]] of Object.entries(RARITIES)) {
    if (roll < chance) return id;
    roll -= chance;
  }
  return 'common';
}

function summary(uid) {
  const owned = mine(uid);
  const lines = Object.values(RARITIES).map(([label, chance, cards]) =>
    `${label} (${chance}%): ${cards.filter((c) => owned.has(c)).length}/${cards.length}`);
  return [
    `🃏 <b>TITAN COLLECTION</b>\n\n${lines.join('\n')}\n💰 ${getUser(uid).points}`,
    keyboard([
      ...Object.entries(RARITIES).map(([id, [label]]) => button(label, data(uid, 'list', id))),
      button('🎴 اسحب', data(uid, 'draw'))
    ])
  ];
}

const freeWait = (uid) =>
  (get('SELECT last_free FROM draws WHERE user_id = ?', uid)?.last_free ?? 0) + FREE_EVERY - Date.now();

function drawView(uid) {
  const wait = freeWait(uid);
  return [
    `🎴 <b>سحب بطاقة</b>\n${wait > 0 ? `السحبة المجانية الجاية من بعد ${formatDuration(wait)}.` : 'عندك سحبة مجانية!'}\n💰 ${getUser(uid).points}`,
    keyboard([
      wait > 0 ? button(`اسحب بـ ${PRICE}`, data(uid, 'pull', 'paid')) : button('🎁 سحبة مجانية', data(uid, 'pull', 'free')),
      button('🃏 بطاقاتي', data(uid, 'home'))
    ])
  ];
}

export const myCards = (ctx) => send(ctx, ...summary(ctx.from.id));
export const drawMenu = (ctx) => send(ctx, ...drawView(ctx.from.id));

export async function onButton(ctx, [owner, action, arg]) {
  const uid = ctx.from.id;
  if (Number(owner) !== uid) return alert(ctx, 'هادي بطاقات لاعب آخر. كتب .بطاقتي');
  const show = async (view) => {
    await ctx.answerCbQuery();
    await edit(ctx, ...view);
  };

  if (action === 'home') return show(summary(uid));
  if (action === 'draw') return show(drawView(uid));
  if (action === 'list' && RARITIES[arg]) {
    const [label, , cards] = RARITIES[arg];
    const owned = mine(uid);
    const lines = cards.map((c) => (owned.has(c) ? `${c} ×${owned.get(c)}` : '❔ ؟؟؟'));
    return show([`${label}\n\n${lines.join('\n')}`, keyboard([button('🔙 رجوع', data(uid, 'home'))])]);
  }
  if (action === 'pull') {
    if (arg === 'free') {
      if (freeWait(uid) > 0) return show(drawView(uid));
      run('INSERT OR REPLACE INTO draws VALUES (?, ?)', uid, Date.now());
    } else if (!spend(uid, PRICE)) {
      return alert(ctx, `خاصك ${PRICE} نقطة.`);
    }
    const [label, , cards] = RARITIES[rollRarity()];
    const card = cards[randomInt(cards.length)];
    const fresh = !mine(uid).has(card);
    run('INSERT INTO cards (user_id, card) VALUES (?, ?) ON CONFLICT DO UPDATE SET qty = qty + 1', uid, card);
    track(uid, 'draw');
    const [, rows] = drawView(uid);
    return show([`🎴 خرجات ليك:\n\n<b>${card}</b>\n${label}${fresh ? '\n✨ بطاقة جديدة!' : ''}`, rows]);
  }
  return ctx.answerCbQuery();
}
