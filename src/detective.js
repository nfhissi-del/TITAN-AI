// TITAN DETECTIVE: قضية وحدة فكل محادثة، والأدلة خاصة بكل لاعب
import { saveUser, getUser, addPoints, markSeen } from './db.js';
import { get, all, run, count, track, addXp } from './store.js';
import { generateCase, LEVELS } from './cases.js';
import { escapeHtml, formatDuration } from './util.js';
import { button, keyboard, send, edit, alert, html } from './ui.js';

export const VOTE_TIME = 90 * 1000;
const SEARCH_WAIT = 15 * 1000;
const DAILY_REWARDS = 5;

const lastSearch = new Map();

const active = (chatId) => {
  const row = get("SELECT * FROM detective_cases WHERE chat_id = ? AND status IN ('open', 'voting')", chatId);
  return row && { ...row, data: JSON.parse(row.data) };
};

const found = (caseId, userId) =>
  all('SELECT clue FROM detective_found WHERE case_id = ? AND user_id = ? ORDER BY clue', caseId, userId)
    .map((r) => r.clue);

const data = (id, ...parts) => ['d', id, ...parts].join(':');

const menu = (row) => keyboard([
  button('🔎 قلب على دليل', data(row.id, 'search')),
  button('📂 الأدلة ديالي', data(row.id, 'clues')),
  button('🗣️ استجواب', data(row.id, 'ask')),
  button('⚖️ فتح الاتهام', data(row.id, 'accuse'))
]);

const intro = (row) => {
  const c = row.data;
  return `🕵️ <b>TITAN DETECTIVE — القضية #${row.id}</b>\n${LEVELS[c.level].label} · ${c.type}\n\n` +
    `<b>${c.title}</b>\nالبارح فالليل اختفى ${c.what}، من ${c.scene}.\n\n` +
    `<b>المشتبه فيهم:</b>\n${c.suspects.map((s) => `• ${s.name} ${s.job}`).join('\n')}\n\n` +
    `جمعو الأدلة واستجوبو، وناقشو هنا. اللي كيبان ليك فالنافذة خاص بيك.`;
};

export function newCase(ctx) {
  const row = active(ctx.chat.id);
  if (row) return send(ctx, `كاينة قضية خدامة دابا.\n\n${intro(row)}`, menu(row));
  return send(ctx, '🕵️ ختار مستوى الصعوبة:', keyboard(
    Object.entries(LEVELS).map(([id, l]) => button(`${l.label} (+${l.reward})`, data(0, 'new', id)))
  ));
}

const noCase = (ctx) => ctx.reply('ما كايناش قضية دابا. كتب .قضية باش تبدا.');

const cluesView = (row, userId) => {
  const mine = found(row.id, userId);
  return [
    `📂 <b>أدلة القضية #${row.id}</b>\nضغط على رقم الدليل باش تقراه (غير اللي لقيتي).`,
    keyboard([
      ...row.data.clues.map((_, i) => button(`دليل ${i + 1}`, data(row.id, 'clue', i))),
      button('🔎 قلب على دليل', data(row.id, 'search'))
    ], 3),
    mine
  ];
};

const suspectsView = (row) => ['🗣️ <b>شكون بغيتي تستجوب؟</b>', keyboard(
  row.data.suspects.map((s, i) => button(`${s.name} ${s.job}`, data(row.id, 'who', i)))
)];

export function evidence(ctx) {
  const row = active(ctx.chat.id);
  if (!row) return noCase(ctx);
  const [text, rows] = cluesView(row, ctx.from.id);
  return send(ctx, text, rows);
}

export function interrogate(ctx) {
  const row = active(ctx.chat.id);
  if (!row) return noCase(ctx);
  return send(ctx, ...suspectsView(row));
}

// الاتهام كيتحل من بعد ما تجمع نص الأدلة على الأقل
async function openVote(ctx, row) {
  if (row.status === 'voting') {
    return sendVote(ctx, row, row.vote_ends);
  }
  const needed = Math.ceil(row.data.clues.length / 2);
  const got = get('SELECT COUNT(DISTINCT clue) AS n FROM detective_found WHERE case_id = ?', row.id).n;
  if (got < needed) return ctx.reply(`⚖️ مازال بكري. خاصكم تلقاو ${needed} أدلة على الأقل (عندكم ${got}).`);
  const ends = Date.now() + VOTE_TIME;
  run("UPDATE detective_cases SET status = 'voting', vote_ends = ? WHERE id = ?", ends, row.id);
  return sendVote(ctx, row, ends);
}

const sendVote = (ctx, row, ends) => send(ctx,
  `⚖️ <b>التصويت النهائي</b>\nشكون هو المذنب؟ صوت واحد لكل لاعب.\nباقي ${formatDuration(Math.max(0, ends - Date.now()))}.`,
  keyboard(row.data.suspects.map((s, i) => button(s.name, data(row.id, 'vote', i)))));

export function accuse(ctx) {
  const row = active(ctx.chat.id);
  return row ? openVote(ctx, row) : noCase(ctx);
}

export async function cancel(ctx, isAdmin) {
  const row = active(ctx.chat.id);
  if (!row) return noCase(ctx);
  if (ctx.chat.type !== 'private' && !(await isAdmin(ctx))) return ctx.reply('غير الأدمين يقدر يلغي القضية.');
  run("UPDATE detective_cases SET status = 'cancelled' WHERE id = ?", row.id);
  return ctx.reply(`🚫 تلغات القضية #${row.id}.`);
}

export function history(ctx) {
  const rows = all(`SELECT * FROM detective_cases WHERE chat_id = ? AND status IN ('solved', 'cancelled')
    ORDER BY id DESC LIMIT 10`, ctx.chat.id);
  if (!rows.length) return ctx.reply('مازال ما سالات حتى قضية هنا.');
  const lines = rows.map((r) => {
    const c = JSON.parse(r.data);
    const outcome = r.status === 'cancelled' ? '🚫 تلغات' : `✅ ${r.winners}/${r.voters} عرفو المذنب`;
    return `#${r.id} ${c.title} (${LEVELS[c.level].label}) — ${outcome}`;
  });
  return send(ctx, `🗄️ <b>سجل القضايا</b>\n\n${lines.join('\n')}`);
}

export async function onButton(ctx, [id, action, arg]) {
  const chatId = ctx.chat.id;
  const userId = ctx.from.id;

  if (action === 'new') {
    if (!LEVELS[arg]) return ctx.answerCbQuery();
    if (active(chatId)) return alert(ctx, 'كاينة قضية خدامة ديجا.');
    run('INSERT INTO detective_cases (chat_id, starter, data, created) VALUES (?, ?, ?, ?)',
      chatId, userId, JSON.stringify(generateCase(arg)), Date.now());
    const row = active(chatId);
    await ctx.answerCbQuery();
    return edit(ctx, intro(row), menu(row));
  }

  const row = active(chatId);
  if (!row || row.id !== Number(id)) return alert(ctx, 'هاد القضية سالات.');
  const c = row.data;
  saveUser(ctx.from);
  if (ctx.chat.type !== 'private') markSeen(chatId, userId);

  if (action === 'search') {
    const mine = found(row.id, userId);
    if (mine.length === c.clues.length) return alert(ctx, 'لقيتي كاع الأدلة.');
    const key = `${row.id}:${userId}`;
    const wait = (lastSearch.get(key) ?? 0) + SEARCH_WAIT - Date.now();
    if (wait > 0) return alert(ctx, `⏳ استنى ${Math.ceil(wait / 1000)} ثانية.`);
    lastSearch.set(key, Date.now());
    const left = c.clues.map((_, i) => i).filter((i) => !mine.includes(i));
    // كل لاعب كيبدا من بلاصة مختلفة، باش التعاون يفيد
    const next = left[userId % left.length];
    run('INSERT OR IGNORE INTO detective_found VALUES (?, ?, ?)', row.id, userId, next);
    return alert(ctx, `دليل ${next + 1}: ${c.clues[next]}`);
  }
  if (action === 'clue') {
    const n = Number(arg);
    return alert(ctx, found(row.id, userId).includes(n)
      ? `دليل ${n + 1}: ${c.clues[n]}`
      : '🔒 مازال ما لقيتيش هاد الدليل.');
  }
  if (action === 'clues') {
    const [text, rows] = cluesView(row, userId);
    await ctx.answerCbQuery();
    return send(ctx, text, rows);
  }
  if (action === 'ask') {
    await ctx.answerCbQuery();
    return send(ctx, ...suspectsView(row));
  }
  if (action === 'who') {
    const suspect = c.suspects[Number(arg)];
    if (!suspect) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    return edit(ctx, `🗣️ <b>${escapeHtml(suspect.name)}</b> ${suspect.job}\nختار السؤال:`, keyboard(
      suspect.answers.map(([q], i) => button(q, data(row.id, 'q', `${arg}.${i}`))), 1));
  }
  if (action === 'q') {
    const [s, q] = arg.split('.').map(Number);
    const answer = c.suspects[s]?.answers[q];
    return answer ? alert(ctx, `${c.suspects[s].name}: ${answer[1]}`) : ctx.answerCbQuery();
  }
  if (action === 'accuse') {
    await ctx.answerCbQuery();
    return openVote(ctx, row);
  }
  if (action === 'vote') {
    const suspect = c.suspects[Number(arg)];
    if (row.status !== 'voting' || !suspect) return alert(ctx, 'التصويت ما محلولش.');
    if (Date.now() > row.vote_ends) return alert(ctx, 'سالا وقت التصويت.');
    const inserted = run('INSERT OR IGNORE INTO detective_votes VALUES (?, ?, ?)', row.id, userId, Number(arg));
    if (!inserted.changes) return alert(ctx, 'صوتيتي ديجا. كل لاعب عندو صوت واحد.');
    track(userId, 'vote');
    return alert(ctx, `تسجل صوتك على ${suspect.name}.`);
  }
  return ctx.answerCbQuery();
}

// الموعد محفوظ فالقاعدة، حتى إلا تعاود تشغيل البوت
export async function closeVotes(telegram) {
  const rows = all("SELECT * FROM detective_cases WHERE status = 'voting' AND vote_ends <= ?", Date.now());
  for (const row of rows) {
    const c = JSON.parse(row.data);
    const votes = all('SELECT * FROM detective_votes WHERE case_id = ?', row.id);
    const winners = votes.filter((v) => v.suspect === c.culprit);
    const names = winners.map((v) => {
      const user = getUser(v.user_id);
      // حد يومي باش ما يتجمعوش النقاط بالقضايا السهلة
      if (count(v.user_id, 'case-reward') >= DAILY_REWARDS) return `${escapeHtml(user.name)} (وصلتي للحد اليومي)`;
      track(v.user_id, 'case-reward');
      addPoints(v.user_id, LEVELS[c.level].reward);
      addXp(v.user_id, 40);
      return `${escapeHtml(user.name)} (+${LEVELS[c.level].reward})`;
    });
    run("UPDATE detective_cases SET status = 'solved', winners = ?, voters = ? WHERE id = ?",
      winners.length, votes.length, row.id);
    const tally = c.suspects.map((s, i) => `${s.name}: ${votes.filter((v) => v.suspect === i).length}`).join(' · ');
    await telegram.sendMessage(row.chat_id,
      `🔓 <b>حل القضية #${row.id}</b>\nالمذنب هو: <b>${c.suspects[c.culprit].name}</b>\n\n${c.explanation}\n\n` +
      `الأصوات: ${tally}\n🏆 ${names.join('، ') || 'حتى واحد ما عرفو'}`, html
    ).catch((error) => console.error('Case result error:', error.message));
  }
}
