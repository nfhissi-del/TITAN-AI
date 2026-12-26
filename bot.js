import { Telegraf } from 'telegraf';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const bot = new Telegraf(process.env.BOT_TOKEN);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

bot.start((ctx) => {
  ctx.reply('👑 مرحبا بك في TITAN AI!\nأنا مساعدك الذكي المدعوم بـ Gemini 🤖');
});

bot.help((ctx) => {
  ctx.reply('أرسل رسالة للمحادثة، أو استعمل /image متبوعاً باسم الشخصية للبحث عن صورها.');
});

// البحث عن الصور
bot.command('image', async (ctx) => {
  const prompt = ctx.message.text
    .replace(/^\/image(?:@\w+)?\s*/i, '')
    .trim();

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
      gsrsearch: prompt,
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
    const pages = data.query?.pages || [];

    if (!pages.length) {
      return ctx.reply('ما لقيتش صور لهاد الاسم. جرب اسماً آخر.');
    }

    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl) continue;

      const imageResponse = await fetch(info.thumburl);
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
    }

  } catch (error) {
    console.error('Image search error:', error.message);
    await ctx.reply('وقع مشكل أثناء البحث عن الصور. حاول مرة أخرى.');
  }
});

// المحادثة النصية مع Gemini
bot.on('text', async (ctx) => {
  try {
    await ctx.sendChatAction('typing');

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite',
      contents: ctx.message.text
    });

    await ctx.reply(response.text || 'ما قدرتش نولد جواب.');

  } catch (error) {
    console.error('Gemini error:', error.message);
    await ctx.reply('وقع مشكل، حاول مرة أخرى.');
  }
});

bot.launch();

console.log('👑 TITAN AI + Gemini is running!');

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
