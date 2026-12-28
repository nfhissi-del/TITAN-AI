// TITAN WORLD: الشخصية والاستكشاف والمهام والمنزل والحقيبة
import { randomInt } from 'node:crypto';
import { getUser, addPoints } from './db.js';
import { get, all, run, spend, count, track, addItem, itemQty, addXp } from './store.js';
import { escapeHtml, formatDuration } from './util.js';
import { button, keyboard, send, edit, alert } from './ui.js';

const WELCOME_BONUS = 200;
const EXPLORE_WAIT = 10 * 60 * 1000;

export const CLASSES = {
  knight: '🛡️ فارس الأطلس', mage: '🔮 ساحر النجوم', ranger: '🏹 صياد الغابة',
  pirate: '🏴‍☠️ قرصان الموج', inventor: '⚙️ مخترع التيتان', healer: '🌿 حكيم الأعشاب'
};

// kind: tool = أداة، collect = مقتنى، rare = نادر، find = من المغامرات، decor = ديكور
const ITEMS = {
  torch: ['🔦 مشعل', 'tool', 150], map: ['🗺️ خريطة', 'tool', 250], charm: ['🧿 تميمة الحظ', 'tool', 400],
  coin: ['🪙 عملة قديمة', 'collect'], shell: ['🐚 صدفة ملونة', 'find'], herb: ['🌿 عشبة برية', 'find'],
  feather: ['🪶 ريشة صقر', 'find'], scroll: ['📜 مخطوطة', 'collect'], crystal: ['💎 بلورة الكهف', 'rare'],
  crown: ['👑 تاج مفقود', 'rare'], pearl: ['🦪 لؤلؤة التيتان', 'rare'],
  rug: ['🧶 زربية', 'decor', 120], lamp: ['🏮 فنار', 'decor', 100], sofa: ['🛋️ سداري', 'decor', 300],
  library: ['📚 خزانة كتب', 'decor', 350], fountain: ['⛲ خصة', 'decor', 600], statue: ['🗿 تمثال التيتان', 'decor', 900]
};

const PLACES = {
  city: { name: '🏙️ المدينة', level: 1, finds: ['coin', 'scroll'], rare: 'crown',
    stories: ['عاونتي تاجر ضاعت ليه السلعة', 'لقيتي صرة فزنقة قديمة', 'ربحتي تحدي فساحة المدينة'],
    choice: ['شي حد غريب عرض عليك تدخل لزقاق مظلم.', 'دخل معاه', 'كمل طريقك'] },
  market: { name: '🛒 السوق', level: 1, finds: ['coin', 'feather'], rare: 'pearl',
    stories: ['بعتي بضاعة بثمن مزيان', 'لقيتي صفقة ناضية عند العطار', 'خلصك التاجر على المساعدة'],
    choice: ['بائع كيعرض عليك صندوق مسدود.', 'شري الحظ', 'خليه'] },
  forest: { name: '🌲 الغابة', level: 2, finds: ['herb', 'feather'], rare: 'crystal',
    stories: ['تبعتي أثر غزال حتى لكنز صغير', 'جمعتي أعشاب وبعتيها', 'أنقذتي طائر وكافأك حكيم الغابة'],
    choice: ['سمعتي صوت من ورا الشجر الكثيف.', 'تقدم', 'رجع للور'] },
  island: { name: '🏝️ الجزيرة', level: 3, finds: ['shell', 'coin'], rare: 'pearl',
    stories: ['لقيتي صندوق فالرملة', 'صدتي مع الصيادين', 'قريتي خريطة مكتوبة على صخرة'],
    choice: ['كاين قارب قديم كيتمايل فالموج.', 'طلع ليه', 'بقا فالشط'] },
  cave: { name: '🕳️ الكهف', level: 4, finds: ['scroll', 'coin'], rare: 'crystal',
    stories: ['ضويتي ممر سري', 'فكيتي رموز على الحيط', 'لقيتي عرق ديال الذهب'],
    choice: ['قدامك حفرة غارقة وفقاعها كيبرق شي حاجة.', 'هبط', 'دوز من الجنب'] },
  castle: { name: '🏰 القلعة', level: 5, finds: ['scroll', 'coin'], rare: 'crown',
    stories: ['حليتي باب القاعة المنسية', 'كافأك حارس القلعة', 'لقيتي خزنة ورا لوحة'],
    choice: ['العرش الخاوي فيه زر مخبي.', 'برك عليه', 'ما تقيسوش'] }
};

const MISSIONS = [
  { id: 'explore3', level: 1, key: 'explore', goal: 3, reward: 60, text: 'استكشف 3 مرات' },
  { id: 'city', level: 1, key: 'place:city', goal: 1, reward: 30, text: 'زور المدينة' },
  { id: 'market', level: 1, key: 'place:market', goal: 1, reward: 30, text: 'زور السوق' },
  { id: 'card', level: 1, key: 'draw', goal: 1, reward: 30, text: 'اسحب بطاقة (.اسحب)' },
  { id: 'forest2', level: 2, key: 'place:forest', goal: 2, reward: 70, text: 'زور الغابة مرتين' },
  { id: 'island', level: 3, key: 'place:island', goal: 1, reward: 60, text: 'زور الجزيرة' },
  { id: 'case', level: 2, key: 'vote', goal: 1, reward: 60, text: 'شارك فالتصويت فشي قضية (.قضية)' },
  { id: 'cave', level: 4, key: 'place:cave', goal: 1, reward: 80, text: 'زور الكهف' },
  { id: 'castle', level: 5, key: 'place:castle', goal: 1, reward: 100, text: 'زور القلعة' }
];

const HOUSE = [
  null, ['🛖 كوخ بسيط', 0], ['🏠 دار صغيرة', 300], ['🏡 دار بجنان', 700],
  ['🏘️ رياض', 1500], ['🏰 قصر التيتان', 3000]
];

export const level = (xp) => Math.floor(xp / 100) + 1;
export const character = (id) => get('SELECT * FROM characters WHERE user_id = ?', id);

const owned = (uid, ...parts) => ['w', uid, ...parts].join(':');
const home = (uid) => button('🔙 عالمي', owned(uid, 'me'));

const classPicker = (uid) => [
  '🌍 <b>مرحبا بيك ف TITAN WORLD</b>\nختار نوع الشخصية ديالك:',
  keyboard(Object.entries(CLASSES).map(([id, label]) => button(label, owned(uid, 'class', id))))
];

function profile(uid) {
  const c = character(uid);
  if (!c?.name) return classPicker(uid);
  const lvl = level(c.xp);
  return [
    `🌍 <b>TITAN WORLD</b>\n\n👤 <b>${escapeHtml(c.name)}</b>\n${CLASSES[c.class]}\n` +
    `⭐ المستوى ${lvl} (${c.xp % 100}/100 خبرة)\n${HOUSE[c.house][0]}\n💰 ${getUser(uid).points} عملة`,
    keyboard([
      button('🧭 استكشف', owned(uid, 'map')), button('📋 مهامي', owned(uid, 'missions')),
      button('🏠 منزلي', owned(uid, 'house')), button('🎒 حقيبتي', owned(uid, 'bag'))
    ])
  ];
}

function map(uid) {
  const lvl = level(character(uid).xp);
  const buttons = Object.entries(PLACES).map(([id, p]) =>
    button(lvl >= p.level ? p.name : `🔒 ${p.name} (مستوى ${p.level})`, owned(uid, 'go', id)));
  return ['🧭 <b>فين بغيتي تمشي؟</b>\nاستكشاف واحد كل 10 دقايق.', keyboard([...buttons, home(uid)])];
}

const todaysMissions = (lvl, day) => {
  const pool = MISSIONS.filter((m) => m.level <= lvl);
  // 3 مهام كتتبدل كل نهار
  const offset = Math.floor(Date.parse(day) / 86400000);
  return Array.from({ length: 3 }, (_, i) => pool[(offset + i) % pool.length]);
};

function missions(uid) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date());
  // كنثبتو لائحة النهار حسب المستوى فأول مرة
  let lvl = count(uid, 'mission-level');
  if (!lvl) {
    lvl = level(character(uid).xp);
    run('INSERT OR IGNORE INTO daily (user_id, day, key, n) VALUES (?, ?, ?, ?)', uid, day, 'mission-level', lvl);
  }
  const buttons = [];
  const lines = todaysMissions(lvl, day).map((m) => {
    const done = Math.min(count(uid, m.key), m.goal);
    const claimed = count(uid, `claimed:${m.id}`) > 0;
    if (done >= m.goal && !claimed) buttons.push(button(`🎁 خود ${m.reward}`, owned(uid, 'claim', m.id)));
    return `${claimed ? '✅' : done >= m.goal ? '🎁' : '⬜'} ${m.text} (${done}/${m.goal}) — ${m.reward} عملة`;
  });
  return [`📋 <b>مهام اليوم</b>\n\n${lines.join('\n')}`, keyboard([...buttons, home(uid)])];
}

function house(uid) {
  const c = character(uid);
  const decor = Object.entries(ITEMS).filter(([, i]) => i[1] === 'decor');
  const mine = decor.filter(([id]) => itemQty(uid, id)).map(([, i]) => i[0]);
  const buttons = [];
  const next = HOUSE[c.house + 1];
  // المستوى الحالي فالزر باش ضغطتين ما يطوروش مرتين
  if (next) buttons.push(button(`⬆️ ${next[0]} (${next[1]})`, owned(uid, 'upgrade', c.house)));
  for (const [id, item] of decor) {
    if (!itemQty(uid, id)) buttons.push(button(`${item[0]} (${item[2]})`, owned(uid, 'buy', id)));
  }
  return [
    `🏠 <b>منزل ${escapeHtml(c.name)}</b>\n${HOUSE[c.house][0]} — المستوى ${c.house}/5\n\n` +
    `الديكور: ${mine.join('، ') || 'والو دابا'}\n💰 ${getUser(uid).points}`,
    keyboard([...buttons, home(uid)])
  ];
}

function bag(uid) {
  const items = all('SELECT item, qty FROM inventory WHERE user_id = ?', uid);
  const section = (title, kind) => {
    const list = items.filter((r) => ITEMS[r.item]?.[1] === kind)
      .map((r) => `${ITEMS[r.item][0]}${r.qty > 1 ? ` ×${r.qty}` : ''}`);
    return `${title}: ${list.join('، ') || '—'}`;
  };
  const tools = Object.entries(ITEMS)
    .filter(([id, i]) => i[1] === 'tool' && !itemQty(uid, id))
    .map(([id, i]) => button(`شري ${i[0]} (${i[2]})`, owned(uid, 'buy', id)));
  return [
    `🎒 <b>الحقيبة</b>\n\n💰 العملات: ${getUser(uid).points}\n${section('🧰 الأدوات', 'tool')}\n` +
    `${section('🖼️ المقتنيات', 'collect')}\n${section('✨ النادرة', 'rare')}\n` +
    `${section('🧭 من المغامرات', 'find')}\n${section('🏠 الديكور', 'decor')}\n\n` +
    `المشعل والخريطة كيزيدو فالربح، والتميمة كتزيد فرصة العناصر النادرة.`,
    keyboard([...tools, home(uid)])
  ];
}

const bonus = (uid) => (itemQty(uid, 'torch') ? 5 : 0) + (itemQty(uid, 'map') ? 10 : 0);

function loot(uid, place, extra = 0) {
  const lines = [];
  const rareChance = 4 + (itemQty(uid, 'charm') ? 6 : 0) + extra;
  const roll = randomInt(100);
  const id = roll < rareChance ? place.rare : roll < 55 ? place.finds[randomInt(place.finds.length)] : null;
  if (id) {
    addItem(uid, id);
    lines.push(`🎁 لقيتي: ${ITEMS[id][0]}`);
  }
  return lines;
}

function result(uid, lines) {
  return [lines.join('\n'), keyboard([button('🧭 الخريطة', owned(uid, 'map')), home(uid)])];
}

function explore(uid, placeId) {
  const place = PLACES[placeId];
  run('UPDATE characters SET last_explore = ? WHERE user_id = ?', Date.now(), uid);
  track(uid, 'explore');
  track(uid, `place:${placeId}`);
  const xp = 15 + place.level * 5;
  addXp(uid, xp);

  // مرة على 3 كيكون اختيار بين المغامرة والأمان
  if (randomInt(3) === 0) {
    run('UPDATE characters SET pending_event = ? WHERE user_id = ?', placeId, uid);
    const [question, risk, safe] = place.choice;
    return [`${place.name}\n${question}\n⭐ +${xp} خبرة`,
      keyboard([button(`⚔️ ${risk}`, owned(uid, 'risk')), button(`🚶 ${safe}`, owned(uid, 'safe'))])];
  }
  run('UPDATE characters SET pending_event = NULL WHERE user_id = ?', uid);
  const coins = 10 + place.level * 5 + randomInt(20) + bonus(uid);
  addPoints(uid, coins);
  return result(uid, [
    place.name, `${place.stories[randomInt(place.stories.length)]}.`,
    `💰 +${coins} عملة   ⭐ +${xp} خبرة`, ...loot(uid, place)
  ]);
}

function resolveChoice(uid, risk) {
  const c = character(uid);
  const place = PLACES[c.pending_event];
  if (!place) return null;
  run('UPDATE characters SET pending_event = NULL WHERE user_id = ?', uid);
  if (!risk) {
    addPoints(uid, 10);
    return result(uid, ['مشيتي بالعقل. 💰 +10 عملة']);
  }
  if (randomInt(100) < 55 + bonus(uid)) {
    const coins = 30 + place.level * 10 + randomInt(30);
    addPoints(uid, coins);
    return result(uid, [`🎉 المغامرة نجحات! 💰 +${coins} عملة`, ...loot(uid, place, 10)]);
  }
  const loss = Math.min(getUser(uid).points, 20 + place.level * 5);
  addPoints(uid, -loss);
  return result(uid, [`💥 كان فخ! خسرتي ${loss} عملة.`]);
}

// ---------- الأوامر ----------

const open = (view) => (ctx) => {
  const uid = ctx.from.id;
  const [text, rows] = character(uid)?.name ? view(uid) : classPicker(uid);
  return send(ctx, text, rows);
};

export const myWorld = open(profile);
export const exploreMenu = open(map);
export const missionsMenu = open(missions);
export const houseMenu = open(house);
export const bagMenu = open(bag);

export async function onButton(ctx, [owner, action, arg]) {
  const uid = ctx.from.id;
  if (Number(owner) !== uid) return alert(ctx, 'هادي شخصية لاعب آخر. كتب .عالمي باش تحل ديالك.');

  const show = async (view, toast) => {
    await ctx.answerCbQuery(toast);
    await edit(ctx, ...view);
  };
  const c = character(uid);

  if (action === 'class') {
    if (!CLASSES[arg] || c?.name) return show(profile(uid));
    run(`INSERT INTO characters (user_id, class) VALUES (?, ?)
         ON CONFLICT DO UPDATE SET class = excluded.class`, uid, arg);
    await ctx.answerCbQuery();
    await edit(ctx, `اخترتي: ${CLASSES[arg]} ✅`);
    const user = ctx.from.username
      ? `@${ctx.from.username}`
      : `<a href="tg://user?id=${uid}">${escapeHtml(ctx.from.first_name)}</a>`;
    const prompt = await ctx.reply(`${user} رد على هاد الرسالة بسمية الشخصية ديالك (2 حتى 20 حرف):`, {
      parse_mode: 'HTML',
      reply_markup: { force_reply: true, selective: true }
    });
    return run('UPDATE characters SET name_prompt = ? WHERE user_id = ?', prompt.message_id, uid);
  }
  if (!c?.name) return show(classPicker(uid));

  if (action === 'me') return show(profile(uid));
  if (action === 'map') return show(map(uid));
  if (action === 'missions') return show(missions(uid));
  if (action === 'house') return show(house(uid));
  if (action === 'bag') return show(bag(uid));

  if (action === 'go') {
    const place = PLACES[arg];
    if (!place) return ctx.answerCbQuery();
    if (level(c.xp) < place.level) return alert(ctx, `🔒 خاصك المستوى ${place.level}.`);
    const wait = c.last_explore + EXPLORE_WAIT - Date.now();
    if (wait > 0) return alert(ctx, `⏳ الشخصية عيانة. استنى ${formatDuration(wait)}.`);
    return show(explore(uid, arg));
  }
  if (action === 'risk' || action === 'safe') {
    const view = resolveChoice(uid, action === 'risk');
    return view ? show(view) : alert(ctx, 'هاد الحدث سالا.');
  }
  if (action === 'claim') {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date());
    const mission = todaysMissions(count(uid, 'mission-level') || 1, day).find((m) => m.id === arg);
    if (!mission || count(uid, mission.key) < mission.goal) return alert(ctx, 'المهمة ما كملاتش.');
    if (count(uid, `claimed:${arg}`)) return alert(ctx, 'خديتي هاد المكافأة ديجا.');
    track(uid, `claimed:${arg}`);
    addPoints(uid, mission.reward);
    addXp(uid, 30);
    return show(missions(uid), `+${mission.reward} عملة`);
  }
  if (action === 'upgrade') {
    const next = HOUSE[c.house + 1];
    if (!next || Number(arg) !== c.house) return show(house(uid));
    if (!spend(uid, next[1])) return alert(ctx, `خاصك ${next[1]} عملة.`);
    run('UPDATE characters SET house = house + 1 WHERE user_id = ?', uid);
    addXp(uid, 50);
    return show(house(uid), '🏠 تطورات الدار!');
  }
  if (action === 'buy') {
    const item = ITEMS[arg];
    if (!item?.[2]) return ctx.answerCbQuery();
    const view = item[1] === 'decor' ? house : bag;
    if (itemQty(uid, arg)) return show(view(uid));
    if (!spend(uid, item[2])) return alert(ctx, `خاصك ${item[2]} عملة.`);
    addItem(uid, arg);
    return show(view(uid), `شريتي ${item[0]}`);
  }
  return ctx.answerCbQuery();
}

// كترجع true إلا كانت الرسالة هي سمية الشخصية
export async function takeName(ctx) {
  const c = character(ctx.from.id);
  if (!c || c.name || !c.name_prompt) return false;
  const isReply = ctx.message.reply_to_message?.message_id === c.name_prompt;
  if (!isReply && ctx.chat.type !== 'private') return false;

  const name = ctx.message.text.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{M}\p{N} _-]{2,20}$/u.test(name)) {
    await ctx.reply('السمية خاصها تكون من 2 حتى 20 حرف، بلا رموز. عاود رد على الرسالة.');
    return true;
  }
  run('UPDATE characters SET name = ?, name_prompt = NULL WHERE user_id = ?', name, ctx.from.id);
  addPoints(ctx.from.id, WELCOME_BONUS);
  const [text, rows] = profile(ctx.from.id);
  await send(ctx, `🎉 تخلقات الشخصية! خديتي منزل و ${WELCOME_BONUS} عملة.\n\n${text}`, rows);
  return true;
}
