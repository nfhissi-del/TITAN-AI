export const escapeHtml = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// طاغ للعضو: @username إلا كان، وإلا رابط بالسمية
export const mention = (user) =>
  user.username
    ? `@${user.username}`
    : `<a href="tg://user?id=${user.id}">${escapeHtml(user.first_name || user.name || 'عضو')}</a>`;

// باش "أسد" و"اسد" و"الأسد" يتحسبو بحال بحال
export const normalize = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[.!?؟،,]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^ال/, '');

export function formatDuration(ms) {
  const minutes = Math.ceil(ms / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} ساعة و ${minutes % 60} دقيقة` : `${minutes} دقيقة`;
}
