// الترحيب والوداع
import { chatSettings, saveUser, markSeen } from './db.js';
import { escapeHtml, mention } from './util.js';

// تلغرام يقدر يصيفط نفس الحدث مرتين (رسالة الخدمة و chat_member)
const recent = new Map();
function duplicate(key) {
  const now = Date.now();
  for (const [k, time] of recent) if (now - time > 30000) recent.delete(k);
  if (recent.has(key)) return true;
  recent.set(key, now);
  return false;
}

export async function profilePhoto(telegram, userId) {
  try {
    const { photos } = await telegram.getUserProfilePhotos(userId, 0, 1);
    return photos[0]?.at(-1)?.file_id;
  } catch (error) {
    console.error('Profile photo error:', error.message);
    return undefined;
  }
}

export async function sendWithPhoto(telegram, chatId, userId, text) {
  const photo = userId && (await profilePhoto(telegram, userId));
  if (photo) {
    try {
      return await telegram.sendPhoto(chatId, photo, { caption: text, parse_mode: 'HTML' });
    } catch (error) {
      console.error('Photo send error:', error.message);
    }
  }
  return telegram.sendMessage(chatId, text, { parse_mode: 'HTML' });
}

export async function welcome(ctx, user) {
  if (user.id === ctx.botInfo.id || duplicate(`join:${ctx.chat.id}:${user.id}`)) return;
  recent.delete(`leave:${ctx.chat.id}:${user.id}`);
  if (!user.is_bot) {
    saveUser(user);
    markSeen(ctx.chat.id, user.id);
  }
  if (!chatSettings(ctx.chat.id).welcome) return;

  let count = '';
  try {
    count = `\n👥 عدد الأعضاء: ${await ctx.telegram.getChatMembersCount(ctx.chat.id)}`;
  } catch (error) {
    console.error('Member count error:', error.message);
  }
  await sendWithPhoto(
    ctx.telegram, ctx.chat.id, user.id,
    `👋 مرحبا بيك ${mention(user)}\nف <b>${escapeHtml(ctx.chat.title)}</b>${count}`
  );
}

export async function goodbye(ctx, user) {
  if (user.id === ctx.botInfo.id || duplicate(`leave:${ctx.chat.id}:${user.id}`)) return;
  recent.delete(`join:${ctx.chat.id}:${user.id}`);
  if (!chatSettings(ctx.chat.id).goodbye) return;
  await sendWithPhoto(ctx.telegram, ctx.chat.id, user.id, `👋 الله يسهل عليك ${mention(user)}`);
}
