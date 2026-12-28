// مولد القضايا: كلشي خيالي، والحل دايما واحد ويتستنتج من الأدلة والاستجواب
import { randomInt } from 'node:crypto';

export const LEVELS = {
  easy: { label: '🟢 سهل', suspects: 3, traits: 2, noise: 1, reward: 50 },
  medium: { label: '🟡 متوسط', suspects: 4, traits: 2, noise: 2, reward: 100 },
  hard: { label: '🔴 صعب', suspects: 5, traits: 3, noise: 3, reward: 150 },
  expert: { label: '🟣 خبير', suspects: 6, traits: 3, noise: 4, reward: 250 }
};

const STORIES = [
  { type: 'اختفاء غرض', title: 'المصباح الأزرق', what: 'المصباح الأزرق ديال متحف تيتانيا', scene: 'قاعة العرض' },
  { type: 'أسرار القلاع', title: 'ختم قلعة الغيم', what: 'الختم الملكي ديال قلعة الغيم', scene: 'برج الحراسة' },
  { type: 'الغرفة المغلقة', title: 'السر فالبيت المسدود', what: 'دفتر العالم زرقون من غرفة مسدودة من الداخل', scene: 'المختبر' },
  { type: 'اختفاء شخصية', title: 'فين مشا الحكواتي؟', what: 'الحكواتي الخيالي ميمون، اللي مخبيه شي حد باش ما يحكيش', scene: 'خيمة الحكايات' },
  { type: 'أسرار المدن القديمة', title: 'خريطة مدينة الرمل', what: 'خريطة مدينة الرمل المنسية', scene: 'خزانة المخطوطات' },
  { type: 'الملاحظة والمنطق', title: 'ساعة المنارة', what: 'عقرب ساعة المنارة الكبيرة', scene: 'سطح المنارة' }
];

const NAMES = ['زعفران', 'ياقوتة', 'برقوق', 'نجمة', 'مرجان', 'سنبل', 'غيمة', 'فيروز', 'رعد', 'لبان', 'كهرمان', 'ندى'];
const JOBS = ['🧑‍🍳 طباخ', '🧑‍🌾 جنايني', '🧙 ساحر', '🧑‍🔧 حداد', '🧑‍🎨 رسام', '💂 حارس', '🧑‍🏫 أمين الخزانة', '🧑‍🚀 راصد النجوم'];
const PLACES = ['المطبخ', 'الجنان', 'الإسطبل', 'السطوان', 'الورشة', 'المرصد', 'الصالة', 'القبو'];

// كل صفة: الأثر فمسرح الجريمة + جواب المشتبه فيه
const TRAITS = {
  color: {
    question: 'شنو كنتي لابس؟', values: ['زرق', 'حمر', 'خضر', 'صفر'],
    clue: (v) => `🧵 خيط ${v === 'زرق' ? 'أزرق' : v === 'حمر' ? 'أحمر' : v === 'خضر' ? 'أخضر' : 'أصفر'} معلق فالباب.`,
    answer: (v) => `كنت لابس سلهام ${v}.`
  },
  scent: {
    question: 'فاش كنتي خدام العشية؟', values: ['القرفة', 'النعناع', 'الدخان', 'الصباغة'],
    clue: (v) => `👃 فالمكان ريحة ${v} قوية.`,
    answer: (v) => `كنت خدام بـ${v} العشية كاملة.`
  },
  hand: {
    question: 'بأشمن يد كتكتب؟', values: ['اليمنى', 'اليسرى'],
    clue: (v) => `✋ آثار على القفل كتبين أن اللي حلو استعمل ${v}.`,
    answer: (v) => `كنكتب باليد ${v}.`
  },
  shoe: {
    question: 'أشمن صباط عندك؟', values: ['بلغة', 'بوط', 'صندالة'],
    clue: (v) => `👣 طبعة ديال ${v} حدا الشرجم.`,
    answer: (v) => `ديما لابس ${v}.`
  }
};

const NOISE = [
  '🕯️ شمعة طافية نصها ذايب. ما عرفناش فوقاش تشعلات.',
  '🐈 القط ديال الدار كان كيغوت فنص الليل.',
  '🍵 كاس أتاي بارد فوق الطبلة.',
  '🪟 الشرجم كان محلول شوية، ولكن الغبرة ديالو ما تقاستش.',
  '📝 ورقة مقطعة فيها كلمة "غدا" وصافي.',
  '🔔 ناقوس صغير طايح فالأرض.'
];

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export function generateCase(levelId) {
  const level = LEVELS[levelId];
  const story = STORIES[randomInt(STORIES.length)];
  const names = shuffle(NAMES).slice(0, level.suspects);
  const jobs = shuffle(JOBS).slice(0, level.suspects);
  const places = shuffle(PLACES);
  const traitIds = shuffle(Object.keys(TRAITS)).slice(0, level.traits);
  const culprit = randomInt(level.suspects);

  const solution = Object.fromEntries(traitIds.map((t) => [t, TRAITS[t].values[randomInt(TRAITS[t].values.length)]]));
  const matches = (traits) => traitIds.every((t) => traits[t] === solution[t]);

  const suspects = names.map((name, i) => {
    let traits = { ...solution };
    if (i !== culprit) {
      // البريء كيشبه للمجرم فشي صفات، ولكن ماشي فكلشي
      const different = traitIds[i % traitIds.length];
      do {
        traits = { ...solution };
        const others = TRAITS[different].values.filter((v) => v !== solution[different]);
        traits[different] = others[randomInt(others.length)];
      } while (matches(traits));
    }
    return { name, job: jobs[i], place: places[i], traits };
  });

  // المجرم كيكدب على البلاصة، وواحد بريء كيفضحو
  const witness = (culprit + 1 + randomInt(level.suspects - 1)) % level.suspects;
  const fake = places[level.suspects];
  suspects[culprit].place = fake;

  for (const [i, s] of suspects.entries()) {
    s.answers = [['فين كنتي فوقت الحادثة؟', `كنت ف${s.place}.`]];
    for (const t of traitIds) s.answers.push([TRAITS[t].question, TRAITS[t].answer(s.traits[t])]);
    s.answers.push(['شنو لاحظتي؟', i === witness
      ? `دزت من ${fake} وبقيت تما مدة: كانت خاوية تماما.`
      : i === culprit ? 'والو، كلشي كان هاني.' : `ما خرجتش من ${s.place}، ما شفت حتى حاجة غريبة.`]);
  }

  const clues = shuffle([
    ...traitIds.map((t) => TRAITS[t].clue(solution[t])),
    `⏰ ساعة طايحة وقفات ف11 ديال الليل: هو وقت الحادثة.`,
    ...shuffle(NOISE).slice(0, level.noise)
  ]);

  const lie = `${suspects[culprit].name} قال كان ف${fake}، ولكن ${suspects[witness].name} أكد أنها كانت خاوية`;
  const explanation = `${traitIds.map((t) => TRAITS[t].clue(solution[t])).join('\n')}\n` +
    `كاملين كيتطابقو غير مع ${suspects[culprit].name}. وزيد عليها: ${lie}.`;

  return { ...story, level: levelId, suspects, culprit, clues, explanation };
}
