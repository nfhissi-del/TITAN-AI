import { Telegraf } from 'telegraf';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// الوحدات كتتحمل من بعد dotenv باش تشوف المتغيرات
const db = await import('./src/db.js');
const games = await import('./src/games.js');
const media = await import('./src/media.js');
const group = await import('./src/group.js');
const world = await import('./src/world.js');
const detective = await import('./src/detective.js');
const cards = await import('./src/cards.js');
const ark = await import('./src/ark.js');

const OWNER_USERNAME = (process.env.TELEGRAM_OWNER_USERNAME || 'Nabil55Jr').replace(/^@/, '');

const missing = ['BOT_TOKEN', 'GEMINI_API_KEY'].filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const bot = new Telegraf(process.env.BOT_TOKEN);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const MENU = `👑 TITAN AI — قائمة الأوامر
الأوامر كتخدم بالنقطة ولا بالسلاش

📋 عام
.menu — القائمة
.المالك /owner — مالك البوت
.id — الآيدي ديالك

🤖 الذكاء الاصطناعي
فالخاص: صيفط أي رسالة
فالمجموعة: طاغيني ولا رد على رسالتي

🎮 النقاط والألعاب
.نقاطي /points
.سبين 100 /spin
.المتصدرين /top
.ايموجي /emoji
.أسئلة /quiz

🥷 السرقة والحماية
.سرقة /steal (بالرد ولا بالطاغ، فالمجموعات)
.حماية /protect — 200 نقطة لـ 24 ساعة
.حمايتي /myprotection

🖼️ الصور والأغاني
.صورة سيارة رياضية /photo
.اغنية سمية الأغنية ولا الفنان /song
/image Naruto — صور من ويكيميديا

🌍 TITAN WORLD
.عالمي /world
.استكشف /explore
.مهامي /missions
.منزلي /house
.حقيبتي /bag

🕵️ TITAN DETECTIVE
.قضية /case
.الأدلة /evidence
.استجواب /interrogate
.اتهام /accuse
.سجل_القضايا /cases
.الغاء_القضية /cancelcase (للأدمين)

🃏 TITAN COLLECTION
.بطاقتي /cards
.اسحب /draw

🦖 جزيرة الديناصورات
.بداية سمية /begin
.شخصيتي /me
.جمع /gather
.صنع رمح /craft
.صيد /hunt
.كل /eat

👥 المجموعات (للأدمين)
.ترحيب تشغيل | إيقاف /welcome on | off
.وداع تشغيل | إيقاف /goodbye on | off`;

async function wikimediaImage(ctx, prompt) {
  if (!prompt) {
    return ctx.reply('مثال:\n/image Naruto');
  }

  try {
    await ctx.reply('🔎 كنقلب ليك على الصور...');

    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'search',
      gsrsearch: `filetype:bitmap ${prompt}`,
      gsrnamespace: '6',
      gsrlimit: '2',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '800'
    });

    const response = await fetch(
      `https://commons.wikimedia.org/w/api.php?${params}`,
      {
        headers: {
          'User-Agent': 'TITAN-AI-TelegramBot/1.0'
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Wikimedia error: ${response.status}`);
    }

    const data = await response.json();

    // Wikimedia كترجع 200 حتى ملي كيكون خطأ
    if (data.error) {
      throw new Error(`Wikimedia error: ${data.error.code}`);
    }
    const pages = data.query?.pages || [];

    if (!pages.length) {
      return ctx.reply('ما لقيتش صور لهاد الاسم. جرب اسماً آخر.');
    }

    let sent = 0;

    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl) continue;

      const imageResponse = await fetch(info.thumburl, {
        headers: { 'User-Agent': 'TITAN-AI-TelegramBot/1.0' }
      });
      if (!imageResponse.ok) continue;

      const photo = Buffer.from(await imageResponse.arrayBuffer());

      const metadata = info.extmetadata || {};
      const license = metadata.LicenseShortName?.value || 'غير محددة';
      const author = metadata.Artist?.value
        ?.replace(/<[^>]*>/g, '')
        .slice(0, 150) || 'غير معروف';

      const caption =
        `👑 TITAN AI\n` +
        `📷 ${page.title}\n` +
        `✍️ صاحب الصورة: ${author}\n` +
        `📜 الترخيص: ${license}\n` +
        `🔗 المصدر: ${info.descriptionurl || ''}`;

      await ctx.replyWithPhoto(
        { source: photo, filename: 'titan-image.jpg' },
        { caption: caption.slice(0, 1000) }
      );
      sent++;
    }

    if (!sent) {
      await ctx.reply('ما قدرتش نحمل الصور. حاول مرة أخرى.');
    }

  } catch (error) {
    console.error('Image search error:', error.message);
    await ctx.reply('وقع مشكل أثناء البحث عن الصور. حاول مرة أخرى.');
  }
}

// ---------- المالك والأدمين ----------

const ownerId = () => Number(db.getMeta('owner_id')) || null;

async function isAdmin(ctx) {
  // الأدمين المجهول كيهضر باسم المجموعة
  if (ctx.message.sender_chat?.id === ctx.chat.id) return true;
  if (ctx.from.id === ownerId()) return true;
  const member = await ctx.getChatMember(ctx.from.id);
  return ['creator', 'administrator'].includes(member.status);
}

async function toggle(ctx, column, label, arg) {
  if (ctx.chat.type === 'private') return ctx.reply('هاد الأمر خاص بالمجموعات.');
  if (!(await isAdmin(ctx))) return ctx.reply('هاد الأمر للأدمين فقط.');

  const value = arg.trim().toLowerCase();
  const on = ['تشغيل', 'on'].includes(value);
  if (!on && !['إيقاف', 'ايقاف', 'off'].includes(value)) {
    return ctx.reply(`مثال:\n.${label} تشغيل\n.${label} إيقاف`);
  }
  db.setChatSetting(ctx.chat.id, column, on);
  return ctx.reply(`✅ ${label}: ${on ? 'خدام' : 'واقف'}`);
}

// كيمنع نفس الشخص يطلق بزاف ديال التحميلات فدقة وحدة
const busy = new Set();

// المهام الطويلة كتخدم فالخلفية باش ما توقفش الألعاب وباقي الرسائل
function background(ctx, label, task) {
  task().catch(async (error) => {
    console.error(`${label} error:`, error.message);
    await ctx.reply('وقع مشكل، حاول مرة أخرى.').catch(() => {});
  });
}

function heavy(ctx, label, task) {
  if (busy.has(ctx.from.id)) return ctx.reply('⏳ استنى حتى يسالي الطلب اللي قبل.');
  busy.add(ctx.from.id);
  background(ctx, label, () => task().finally(() => busy.delete(ctx.from.id)));
}

// ---------- الأوامر ----------

const commands = new Map();
function command(names, handler) {
  for (const name of names) commands.set(name, handler);
}
// أوامر النقاط خاصها شخص حقيقي، ماشي أدمين مجهول ولا قناة
const personal = (handler) => (ctx, arg) =>
  ctx.from.is_bot ? ctx.reply('استعمل هاد الأمر بالحساب ديالك، ماشي كمجهول.') : handler(ctx, arg);
const groupOnly = (handler) => (ctx, arg) =>
  ctx.chat.type === 'private' ? ctx.reply('هاد الأمر خاص بالمجموعات.') : handler(ctx, arg);

command(['start', 'menu', 'help', 'القائمة', 'الأوامر', 'الاوامر'], (ctx) => ctx.reply(MENU));
command(['id', 'ايدي', 'آيدي'], (ctx) => ctx.reply(`🆔 الآيدي ديالك: ${ctx.from.id}`));
command(['owner', 'المالك', 'مالك'], (ctx) =>
  background(ctx, 'Owner', () =>
    group.sendWithPhoto(ctx.telegram, ctx.chat.id, ownerId(), `👑 مالك البوت\n@${OWNER_USERNAME}`)));
command(['points', 'نقاطي'], personal(games.points));
command(['spin', 'سبين'], personal(games.spin));
command(['top', 'المتصدرين'], games.leaderboard);
command(['emoji', 'ايموجي', 'إيموجي'], games.emojiGame);
command(['quiz', 'أسئلة', 'اسئلة', 'اسئله', 'أسئله'], games.quizGame);
command(['steal', 'سرقة', 'سرقه'], groupOnly(personal(games.steal)));
command(['protect', 'حماية', 'حمايه'], personal(games.protect));
command(['myprotection', 'حمايتي'], personal(games.myProtection));
command(['photo', 'صورة', 'صوره'], (ctx, arg) =>
  arg ? heavy(ctx, 'Photo', () => media.sendPhotos(ctx, ai, arg)) : ctx.reply('مثال:\n.صورة سيارة رياضية'));
command(['song', 'اغنية', 'أغنية', 'اغنيه', 'أغنيه'], (ctx, arg) =>
  arg ? heavy(ctx, 'Song', () => media.sendSong(ctx, arg)) : ctx.reply('مثال:\n.اغنية سمية الفنان'));
command(['image'], (ctx, arg) => heavy(ctx, 'Image', () => wikimediaImage(ctx, arg)));
command(['welcome', 'ترحيب'], (ctx, arg) => toggle(ctx, 'welcome', 'ترحيب', arg));
command(['goodbye', 'وداع'], (ctx, arg) => toggle(ctx, 'goodbye', 'وداع', arg));

command(['world', 'عالمي'], personal(world.myWorld));
command(['explore', 'استكشف'], personal(world.exploreMenu));
command(['missions', 'مهامي'], personal(world.missionsMenu));
command(['house', 'منزلي'], personal(world.houseMenu));
command(['bag', 'حقيبتي'], personal(world.bagMenu));
command(['case', 'قضية', 'قضيه'], personal(detective.newCase));
command(['evidence', 'الأدلة', 'الادلة', 'الأدله', 'الادله'], personal(detective.evidence));
command(['interrogate', 'استجواب'], personal(detective.interrogate));
command(['accuse', 'اتهام', 'إتهام'], personal(detective.accuse));
command(['cancelcase', 'الغاء_القضية', 'إلغاء_القضية'], (ctx) => detective.cancel(ctx, isAdmin));
command(['cases', 'سجل_القضايا'], detective.history);
command(['cards', 'بطاقتي'], personal(cards.myCards));
command(['draw', 'اسحب'], personal(cards.drawMenu));

command(['begin', 'بداية', 'بدايه'], personal(ark.start));
command(['me', 'شخصيتي'], personal(ark.profile));
command(['gather', 'جمع'], personal(ark.gather));
command(['craft', 'صنع'], personal(ark.craft));
command(['hunt', 'صيد'], personal(ark.hunt));
command(['eat', 'كل'], personal(ark.eat));

// الأزرار: أول حرف كيحدد النظام
const buttons = { w: world.onButton, d: detective.onButton, c: cards.onButton };
bot.on('callback_query', async (ctx) => {
  const [system, ...parts] = (ctx.callbackQuery.data ?? '').split(':');
  if (!buttons[system] || !ctx.chat) return ctx.answerCbQuery();
  db.saveUser(ctx.from);
  if (ctx.chat.type !== 'private') db.markSeen(ctx.chat.id, ctx.from.id);
  try {
    await buttons[system](ctx, parts);
  } catch (error) {
    console.error('Button error:', error.message);
    await ctx.answerCbQuery('وقع مشكل، حاول مرة أخرى.').catch(() => {});
  }
});

// ---------- الذكاء الاصطناعي ----------

function addressedToBot(ctx) {
  const { message } = ctx;
  if (ctx.chat.type === 'private') return true;
  if (message.reply_to_message?.from?.id === ctx.botInfo.id) return true;
  const me = `@${ctx.botInfo.username}`.toLowerCase();
  return (message.entities ?? []).some((e) =>
    (e.type === 'mention' && message.text.slice(e.offset, e.offset + e.length).toLowerCase() === me) ||
    (e.type === 'text_mention' && e.user.id === ctx.botInfo.id));
}

async function chat(ctx) {
  const question = ctx.message.text
    .replace(new RegExp(`@${ctx.botInfo.username}`, 'gi'), '')
    .trim() || 'سلام';
  const previous = ctx.message.reply_to_message?.text;

  await ctx.sendChatAction('typing');

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: previous ? `الرسالة السابقة:\n${previous}\n\nالرد ديال المستخدم:\n${question}` : question,
    config: {
      systemInstruction:
        'You are TITAN AI, a Telegram assistant. Reply in the same language as the user. ' +
        'If the user writes Moroccan Darija (in Arabic or Latin letters), reply in Moroccan Darija.'
    }
  });

  // Telegram كيقبل 4096 حرف كحد أقصى فالرسالة الوحدة
  const answer = response.text || 'ما قدرتش نولد جواب.';
  for (let i = 0; i < answer.length; i += 4096) {
    await ctx.reply(answer.slice(i, i + 4096), { reply_parameters: { message_id: ctx.message.message_id, allow_sending_without_reply: true } });
  }
}

// ---------- الأحداث ----------

// كنسجلو كل مستخدم، وأول مرة يهضر المالك كنحفظو الآيدي ديالو
bot.use((ctx, next) => {
  const { message, from } = ctx;
  if (message && from && !from.is_bot) {
    db.saveUser(from);
    if (ctx.chat.type !== 'private') db.markSeen(ctx.chat.id, from.id);
    if (!ownerId() && from.username?.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
      db.setMeta('owner_id', from.id);
    }
    const replied = message.reply_to_message;
    if (ctx.chat.type !== 'private' && replied?.from && !replied.from.is_bot) {
      db.saveUser(replied.from);
      db.markSeen(ctx.chat.id, replied.from.id);
    }
  }
  return next();
});

bot.on('new_chat_members', (ctx) => {
  for (const user of ctx.message.new_chat_members) {
    background(ctx, 'Welcome', () => group.welcome(ctx, user));
  }
});

bot.on('left_chat_member', (ctx) => {
  background(ctx, 'Goodbye', () => group.goodbye(ctx, ctx.message.left_chat_member));
});

const isMember = (m) =>
  ['creator', 'administrator', 'member'].includes(m.status) || (m.status === 'restricted' && m.is_member);

bot.on('chat_member', (ctx) => {
  const { old_chat_member: before, new_chat_member: after } = ctx.chatMember;
  if (ctx.chat.type === 'channel' || isMember(before) === isMember(after)) return;
  const handler = isMember(after) ? group.welcome : group.goodbye;
  handler(ctx, after.user).catch((error) => console.error('Member event error:', error.message));
});

bot.on('text', async (ctx) => {
  const { text } = ctx.message;
  const match = text.match(/^[./]([^\s@./]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/);

  if (match) {
    const [, name, target, arg = ''] = match;
    if (target && target.toLowerCase() !== ctx.botInfo.username.toLowerCase()) return;
    const handler = commands.get(name.toLowerCase());
    if (handler) return handler(ctx, arg.trim());
    // فالمجموعة ما كنجاوبوش على أوامر بوتات أخرى
    if (text.startsWith('/') && (ctx.chat.type === 'private' || target)) {
      return ctx.reply('هاد الأمر ما معروفش. استعمل /menu');
    }
  }

  if (text.startsWith('/')) return;
  if (!ctx.from.is_bot && (await world.takeName(ctx))) return;
  // الأنونيم والقنوات ما كيلعبوش
  if (!ctx.from.is_bot && (await games.tryAnswer(ctx))) return;
  if (games.hasGame(ctx.chat.id)) {
    const replied = ctx.message.reply_to_message?.message_id;
    if (ctx.chat.type === 'private' || games.isGameMessage(ctx.chat.id, replied)) return;
  }
  if (addressedToBot(ctx)) background(ctx, 'Gemini', () => chat(ctx));
});

bot.catch((error) => {
  console.error('Bot error:', error.message);
});

bot.launch({ allowedUpdates: ['message', 'chat_member', 'callback_query'] }, () => {
  console.log('👑 TITAN AI + Gemini is running!');
  setInterval(() => {
    detective.closeVotes(bot.telegram).catch((error) => console.error('Vote timer error:', error.message));
  }, 5000).unref();
  bot.telegram
    .setMyCommands(Object.entries({
      menu: 'قائمة الأوامر', owner: 'مالك البوت', id: 'الآيدي ديالك', points: 'نقاطي',
      spin: 'سبين', top: 'المتصدرين', emoji: 'لعبة الإيموجي', quiz: 'أسئلة',
      steal: 'سرقة', protect: 'حماية', myprotection: 'حمايتي', photo: 'صور',
      song: 'أغنية', image: 'صور ويكيميديا', welcome: 'الترحيب on/off', goodbye: 'الوداع on/off', world: 'عالمي', explore: 'استكشف',
      missions: 'مهامي', house: 'منزلي', bag: 'حقيبتي', case: 'قضية جديدة', evidence: 'الأدلة',
      interrogate: 'استجواب', accuse: 'اتهام', cases: 'سجل القضايا', cancelcase: 'إلغاء القضية',
      cards: 'بطاقتي', draw: 'اسحب بطاقة', begin: 'بداية الجزيرة', me: 'شخصيتي', gather: 'جمع',
      craft: 'صنع', hunt: 'صيد', eat: 'كل'
    }).map(([name, description]) => ({ command: name, description })))
    .catch((error) => console.error('setMyCommands error:', error.message));
})
  .catch((error) => {
    console.error('Bot launch failed:', error.message);
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
