// الصور والأغاني

const USER_AGENT = 'TITAN-AI-TelegramBot/1.0 (https://github.com/nfhissi-del/TITAN-AI)';
const MAX_PHOTO = 10 * 1024 * 1024;
const MAX_AUDIO = 49 * 1024 * 1024;
const AUDIUS = 'https://api.audius.co/v1';

const request = (url, timeout = 20000) =>
  fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(timeout) });

async function json(url, label) {
  const response = await request(url);
  if (!response.ok) throw new Error(`${label} error: ${response.status}`);
  return response.json();
}

async function download(url, limit, type, timeout) {
  const response = await request(url, timeout);
  if (!response.ok || !response.headers.get('content-type')?.startsWith(type)) return null;
  if (Number(response.headers.get('content-length')) > limit) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// مواقع الصور ما كتفهمش العربية، فكنترجمو الطلب وكنرفضو المحتوى غير اللائق
async function searchTerm(ai, prompt) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        systemInstruction:
          'Translate the image search request into a short English search query (Moroccan Darija or any language). ' +
          'Reply with the query only. Reply exactly BLOCKED if it asks for sexual, gory or otherwise unsafe imagery.'
      }
    });
    const term = response.text?.trim();
    if (!term) throw new Error('empty translation');
    return term.slice(0, 100);
  } catch (error) {
    console.error('Translation error:', error.message);
    return null;
  }
}

async function findImages(term) {
  const key = process.env.PIXABAY_API_KEY;
  if (key) {
    try {
      const params = new URLSearchParams({
        key, q: term, safesearch: 'true', image_type: 'photo', per_page: '10'
      });
      const data = await json(`https://pixabay.com/api/?${params}`, 'Pixabay');
      if (data.hits.length) {
        return data.hits.map((hit) => ({ url: hit.webformatURL, credit: `Pixabay — ${hit.user}` }));
      }
    } catch (error) {
      console.error(error.message);
    }
  }
  const params = new URLSearchParams({ q: term, page_size: '10', mature: 'false' });
  const data = await json(`https://api.openverse.org/v1/images/?${params}`, 'Openverse');
  return data.results.map((image) => ({
    url: image.thumbnail || image.url,
    credit: `${image.creator || 'غير معروف'} — ${image.license.toUpperCase()}`
  }));
}

export async function sendPhotos(ctx, ai, prompt) {
  await ctx.reply('🔎 كنقلب ليك على الصور...');
  const term = await searchTerm(ai, prompt);
  if (term === 'BLOCKED') return ctx.reply('ما نقدرش نقلب على هاد النوع ديال الصور.');
  // بلا ترجمة ما عندنا حتى تأكيد أن الطلب آمن
  if (!term) return ctx.reply('وقع مشكل فالبحث عن الصور. حاول مرة أخرى.');

  let sent = 0;
  for (const image of await findImages(term)) {
    if (sent === 3) break;
    try {
      const photo = await download(image.url, MAX_PHOTO, 'image/');
      if (!photo) continue;
      await ctx.replyWithPhoto({ source: photo }, { caption: `📷 ${image.credit}`.slice(0, 1000) });
      sent++;
    } catch (error) {
      console.error('Photo error:', error.message);
    }
  }
  if (!sent) await ctx.reply('ما لقيتش صور مناسبة. جرب كلمات أخرى.');
}

// Audius: غير الأغاني اللي الفنان سمح بتحميلها
export async function sendSong(ctx, query) {
  await ctx.reply('🎵 كنقلب على الأغنية...');
  const params = new URLSearchParams({
    query, limit: '100', only_downloadable: 'true', app_name: 'TITAN-AI'
  });
  const { data = [] } = await json(`${AUDIUS}/tracks/search?${params}`, 'Audius');
  const tracks = data.filter(
    (t) => t.is_downloadable && t.access?.download && !t.is_delete && t.duration <= 900
  );

  for (const track of tracks.slice(0, 3)) {
    try {
      const audio = await download(
        `${AUDIUS}/tracks/${track.id}/stream?app_name=TITAN-AI`, MAX_AUDIO, 'audio/', 60000
      );
      if (!audio) continue;
      await ctx.sendChatAction('upload_voice');
      return await ctx.replyWithAudio(
        { source: audio, filename: 'song.mp3' },
        {
          title: track.title,
          performer: track.user.name,
          duration: track.duration,
          caption: `🎵 ${track.title}\n🎤 ${track.user.name}\nالمصدر: Audius`.slice(0, 1000)
        }
      );
    } catch (error) {
      console.error('Song download error:', error.message);
    }
  }
  return ctx.reply(
    'ما لقيتش هاد الأغنية. كنصيفط غير الأغاني اللي الفنان ديالها سمح بتحميلها (Audius)، جرب سمية ولا فنان آخر.'
  );
}
