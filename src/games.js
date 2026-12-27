// النقاط والألعاب والسرقة والحماية
import { randomInt } from 'node:crypto';
import {
  getUser, saveUser, findByUsername, addPoints, setProtection, setLastSteal, topUsers
} from './db.js';
import { escapeHtml, mention, normalize, formatDuration } from './util.js';

const HOUR = 60 * 60 * 1000;
const PROTECTION_PRICE = 200;
const PROTECTION_TIME = 24 * HOUR;
const MAX_STEAL = 500;
const STEAL_PENALTY = 100;
const REWARD = 100;

const html = { parse_mode: 'HTML' };

export const points = (ctx) =>
  ctx.reply(`💰 عندك ${getUser(ctx.from.id).points} نقطة.`);

export function spin(ctx, arg) {
  const bet = Number(normalize(arg));
  if (!Number.isSafeInteger(bet) || bet <= 0) return ctx.reply('مثال:\n.سبين 100');

  const { points: balance } = getUser(ctx.from.id);
  if (bet > balance) return ctx.reply(`ما عندكش هاد المبلغ. رصيدك ${balance} نقطة.`);

  const roll = randomInt(100);
  const gain = roll < 3 ? bet * 2 : roll < 48 ? bet : -bet;
  addPoints(ctx.from.id, gain);
  const title = roll < 3 ? '🎰 جاكبوت!' : gain > 0 ? '🎰 ربحتي!' : '🎰 خسرتي';
  return ctx.reply(`${title}\n${gain > 0 ? '+' : ''}${gain} نقطة\n💰 رصيدك: ${balance + gain}`);
}

export function leaderboard(ctx) {
  const users = topUsers(ctx.chat.type === 'private' ? null : ctx.chat.id);
  const medals = ['👑', '🥈', '🥉'];
  const lines = users.map(
    (u, i) => `${medals[i] ?? `${i + 1}.`} ${escapeHtml(u.name)} — ${u.points}`
  );
  return ctx.reply(`🏆 المتصدرين\n\n${lines.join('\n')}`, html);
}

// ---------- السرقة والحماية ----------

function stealTarget(ctx) {
  const message = ctx.message;
  for (const entity of message.entities ?? []) {
    if (entity.type === 'text_mention') return saveUser(entity.user) && entity.user;
    if (entity.type === 'mention') {
      const username = message.text.slice(entity.offset + 1, entity.offset + entity.length);
      if (username.toLowerCase() === ctx.botInfo.username.toLowerCase()) return ctx.botInfo;
      const user = findByUsername(username);
      return user ? { id: user.id, username: user.username, first_name: user.name } : 'unknown';
    }
  }
  const reply = message.reply_to_message;
  if (reply && !reply.forum_topic_created && !reply.sender_chat) return reply.from;
  return null;
}

export function steal(ctx) {
  const target = stealTarget(ctx);
  if (target === 'unknown') {
    return ctx.reply('ما كنعرفش هاد العضو باقي. خاصو يكتب شي حاجة فالمجموعة، ولا رد على رسالتو.');
  }
  if (!target) return ctx.reply('رد على رسالة العضو ولا طاغيه:\n.سرقة @username');
  if (target.id === ctx.from.id) return ctx.reply('ما يمكنش تسرق راسك 😅');
  if (target.is_bot || target.id === ctx.botInfo.id) return ctx.reply('ما يمكنش تسرق بوت 🤖');

  const thief = getUser(ctx.from.id);
  const victim = getUser(target.id) ?? saveUser(target);
  const now = Date.now();

  const wait = thief.last_steal + HOUR - now;
  if (wait > 0) return ctx.reply(`⏳ استنى ${formatDuration(wait)} قبل ما تسرق مرة أخرى.`);
  if (victim.protected_until > now) return ctx.reply('🛡️ هاد العضو محمي، ما تقدرش تسرقو.');
  if (victim.points <= 0) return ctx.reply('هاد العضو ما عندو حتى نقطة.');

  setLastSteal(thief.id, now);

  if (randomInt(2) === 0) {
    const amount = randomInt(1, Math.min(MAX_STEAL, victim.points) + 1);
    addPoints(victim.id, -amount);
    addPoints(thief.id, amount);
    return ctx.reply(`🥷 ${mention(ctx.from)} سرق ${amount} نقطة من ${mention(target)}!`, html);
  }

  const penalty = Math.min(STEAL_PENALTY, thief.points);
  addPoints(thief.id, -penalty);
  return ctx.reply(`🚨 ${mention(ctx.from)} حصلتي! خسرتي ${penalty} نقطة.`, html);
}

export function protect(ctx) {
  const user = getUser(ctx.from.id);
  const left = user.protected_until - Date.now();
  if (left > 0) return ctx.reply(`🛡️ راك محمي ديجا. باقي ${formatDuration(left)}.`);
  if (user.points < PROTECTION_PRICE) {
    return ctx.reply(`الحماية بـ ${PROTECTION_PRICE} نقطة، ورصيدك غير ${user.points}.`);
  }
  addPoints(user.id, -PROTECTION_PRICE);
  setProtection(user.id, Date.now() + PROTECTION_TIME);
  return ctx.reply(`🛡️ تفعلات الحماية لمدة 24 ساعة (-${PROTECTION_PRICE} نقطة).`);
}

export function myProtection(ctx) {
  const left = getUser(ctx.from.id).protected_until - Date.now();
  return ctx.reply(left > 0 ? `🛡️ باقي ليك ${formatDuration(left)} ديال الحماية.` : 'ما عندكش حماية دابا. استعمل .حماية');
}

// ---------- الألعاب ----------

const EMOJIS = [
  ['🦁', 'أسد', 'سبع', 'lion'], ['🐘', 'فيل', 'elephant'], ['🍎', 'تفاحة', 'تفاح', 'apple'],
  ['🍌', 'موز', 'بنان', 'بنانة', 'banana'], ['🚗', 'سيارة', 'طوموبيل', 'car'], ['✈️', 'طائرة', 'طيارة', 'plane', 'airplane'],
  ['🐪', 'جمل', 'camel'], ['🐢', 'سلحفاة', 'فكرون', 'turtle'], ['🐟', 'سمكة', 'سمك', 'حوتة', 'حوت', 'fish'],
  ['🌙', 'قمر', 'هلال', 'moon'], ['☀️', 'شمس', 'شمش', 'sun'], ['🔑', 'مفتاح', 'ساروت', 'key'],
  ['📚', 'كتب', 'كتوبا', 'books'], ['⚽', 'كرة', 'كورة', 'ball', 'football'], ['🍉', 'بطيخ', 'دلاح', 'دلاحة', 'watermelon'],
  ['🐝', 'نحلة', 'bee'], ['🦋', 'فراشة', 'butterfly'], ['☂️', 'مظلة', 'مطرية', 'umbrella'],
  ['🕷️', 'عنكبوت', 'رتيلة', 'spider'], ['🥕', 'جزر', 'خيزو', 'carrot'], ['🐇', 'أرنب', 'قنية', 'rabbit'],
  ['🚲', 'دراجة', 'بشكليط', 'بيكالة', 'bike', 'bicycle'], ['🏠', 'دار', 'منزل', 'house'], ['🐓', 'ديك', 'فروج', 'rooster']
];

const QUESTIONS = [
  ['شنو هي عاصمة المغرب؟', 'الرباط', 'rabat'],
  ['شحال من قارة كاينة فالعالم؟', '7', 'سبعة', 'سبعه'],
  ['شنو هو أكبر محيط؟', 'الهادئ', 'المحيط الهادئ', 'الهادي', 'pacific'],
  ['شنو هو أقرب كوكب للشمس؟', 'عطارد', 'mercury'],
  ['شحال من يوم فالسنة الكبيسة؟', '366'],
  ['شنو هي عاصمة اليابان؟', 'طوكيو', 'tokyo'],
  ['شنو هو أطول نهر فإفريقيا؟', 'النيل', 'nile'],
  ['شحال من لاعب فكل فريق ديال كرة القدم فالتيران؟', '11', 'حداش'],
  ['شنو هو الغاز اللي كنتنفسو باش نعيشو؟', 'الأوكسجين', 'أكسجين', 'اوكسيجين', 'oxygen'],
  ['شنو هو أسرع حيوان فالبر؟', 'الفهد', 'فهد', 'cheetah'],
  ['شنو هي عاصمة فرنسا؟', 'باريس', 'paris'],
  ['شحال كيساوي 12 × 12؟', '144'],
  ['شنو هو الكوكب الأحمر؟', 'المريخ', 'mars'],
  ['شنو هي أكبر صحراء حارة فالعالم؟', 'الصحراء الكبرى', 'الصحراء', 'sahara'],
  ['شحال من ضلع عند المسدس (الشكل الهندسي)؟', '6', 'ستة'],
  ['شنو هي عاصمة مصر؟', 'القاهرة', 'cairo'],
  ['شنو هو الرمز الكيميائي ديال الذهب؟', 'au'],
  ['فأي مدينة كاين جامع الحسن الثاني؟', 'الدار البيضاء', 'كازا', 'كازابلانكا', 'casablanca'],
  ['شنو هو أكبر حيوان فالعالم؟', 'الحوت الأزرق', 'blue whale'],
  ['شحال من سورة فالقرآن؟', '114'],
  ['شنو هي أعلى قمة فالمغرب؟', 'توبقال', 'جبل توبقال', 'toubkal'],
  ['شنو هي عاصمة إسبانيا؟', 'مدريد', 'madrid']
];

// لعبة وحدة فكل محادثة
const active = new Map();

export const hasGame = (chatId) => active.has(chatId);
export const isGameMessage = (chatId, messageId) => active.get(chatId)?.messageId === messageId;

const pick = (list) => list[randomInt(list.length)];

async function startGame(ctx, { prompt, answers, seconds }) {
  const chatId = ctx.chat.id;
  if (active.has(chatId)) return ctx.reply('كاينة لعبة خدامة دابا، جاوب عليها أولا.');

  const game = { answers: answers.map(normalize), solution: answers[0] };
  active.set(chatId, game);
  try {
    game.messageId = (await ctx.reply(prompt)).message_id;
  } catch (error) {
    active.delete(chatId);
    throw error;
  }
  // المؤقت كيبدا من بعد ما توصل الرسالة
  if (active.get(chatId) !== game) return;
  game.timer = setTimeout(() => {
    active.delete(chatId);
    ctx.reply(`⌛ سالا الوقت! الجواب هو: ${game.solution}`)
      .catch((error) => console.error('Game timeout error:', error.message));
  }, seconds * 1000);
}

export function emojiGame(ctx) {
  const [emoji, ...names] = pick(EMOJIS);
  return startGame(ctx, {
    prompt: `${emoji}\n\nشنو سمية هاد الإيموجي؟ عندكم 10 ثواني! (+${REWARD} نقطة)`,
    answers: names,
    seconds: 10
  });
}

export function quizGame(ctx) {
  const [question, ...answers] = pick(QUESTIONS);
  return startGame(ctx, {
    prompt: `❓ ${question}\n\nعندكم 30 ثانية! (+${REWARD} نقطة)`,
    answers,
    seconds: 30
  });
}

// كترجع true إلا كان الجواب صحيح
export async function tryAnswer(ctx) {
  const game = active.get(ctx.chat.id);
  if (!game || !game.answers.includes(normalize(ctx.message.text))) return false;

  clearTimeout(game.timer);
  active.delete(ctx.chat.id);
  addPoints(ctx.from.id, REWARD);
  await ctx.reply(
    `✅ ${mention(ctx.from)} جاوب صحيح وربح ${REWARD} نقطة!\n💰 رصيدك: ${getUser(ctx.from.id).points}`,
    html
  );
  return true;
}
