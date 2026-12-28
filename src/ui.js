// أدوات مشتركة ديال الأزرار
export const html = { parse_mode: 'HTML' };

export const button = (text, data) => ({ text, callback_data: data });

export const keyboard = (buttons, perRow = 2) => {
  const rows = [];
  for (let i = 0; i < buttons.length; i += perRow) rows.push(buttons.slice(i, i + perRow));
  return { inline_keyboard: rows };
};

export const send = (ctx, text, rows) =>
  ctx.reply(text, { ...html, reply_markup: rows });

// تعديل نفس الرسالة، وتلغرام كيعطي خطأ إلا ما تبدل والو
export async function edit(ctx, text, rows) {
  try {
    await ctx.editMessageText(text, { ...html, reply_markup: rows });
  } catch (error) {
    if (!error.message.includes('message is not modified')) throw error;
  }
}

// نافذة خاصة كيشوفها غير اللي ضغط (الحد 200 حرف)
export const alert = (ctx, text) => ctx.answerCbQuery(text.slice(0, 200), { show_alert: true });
