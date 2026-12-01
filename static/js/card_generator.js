export const CARD_STYLES = [
  { id: 'emerald', name_ar: 'الزمردي الملكي', bg1: '#0C3527', bg2: '#17523E', text: '#FAF7F0', accent: '#D0AF6C', border: '#B8924A' },
  { id: 'ivory', name_ar: 'العاجي الدافئ', bg1: '#FAF7F0', bg2: '#EFE7D4', text: '#0F3D2E', accent: '#9C7835', border: '#C9B382' },
  { id: 'black_gold', name_ar: 'الأسود والذهبي', bg1: '#0B0F0E', bg2: '#171E1B', text: '#F4EFE4', accent: '#D4AF6A', border: '#B8924A' },
  { id: 'minimal', name_ar: 'البسيط الهادئ', bg1: '#FFFFFF', bg2: '#F6F8F7', text: '#1A2D26', accent: '#4E7A66', border: '#D5E0DA' },
  { id: 'nature', name_ar: 'الميرمية والطبيعة', bg1: '#E5EFE8', bg2: '#D0E2D6', text: '#0F3D2E', accent: '#4E7A66', border: '#7DA390' },
  { id: 'geometric', name_ar: 'الزخرفة الهندسية', bg1: '#122921', bg2: '#091914', text: '#FAF7F0', accent: '#E0BE79', border: '#D0AF6C', pattern: true },
];

function wrapArabicText(ctx, text, maxWidth) {
  const words = (text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderCardToCanvas(canvas, { text, source, categoryLabel, styleId = 'emerald' }) {
  const style = CARD_STYLES.find((s) => s.id === styleId) || CARD_STYLES[0];
  const W = 1080;
  const H = 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, style.bg1);
  grad.addColorStop(1, style.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric lattice
  ctx.save();
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = style.pattern ? 0.14 : 0.06;
  ctx.lineWidth = 1.5;
  for (let x = 90; x < W; x += 180) {
    for (let y = 90; y < H; y += 180) {
      ctx.strokeRect(x - 42, y - 42, 84, 84);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-42, -42, 84, 84);
      ctx.restore();
    }
  }
  ctx.restore();

  // Outer & Inner Frame
  ctx.strokeStyle = style.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, W - 84, H - 84);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(58, 58, W - 116, H - 116);

  // Category Pill Top
  ctx.fillStyle = style.accent;
  ctx.font = '600 30px Cairo, Tajawal, Arial';
  ctx.textAlign = 'center';
  ctx.fillText(categoryLabel || 'سكينة', W / 2, 145);

  // Divider line
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 120, 178);
  ctx.lineTo(W / 2 + 120, 178);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Main Arabic Text
  const fontSize = text.length > 260 ? 38 : text.length > 140 ? 44 : 52;
  ctx.fillStyle = style.text;
  ctx.font = `700 ${fontSize}px Amiri, Cairo, serif`;
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  const lines = wrapArabicText(ctx, text, W - 200);
  const lineH = fontSize * 1.68;
  const startY = Math.max(270, H / 2 - (lines.length * lineH) / 2 + 20);
  lines.slice(0, 10).forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, startY + idx * lineH);
  });

  // Source
  if (source) {
    ctx.fillStyle = style.accent;
    ctx.font = '600 28px Cairo, Arial';
    ctx.fillText(source, W / 2, H - 185);
  }

  // Brand footer
  ctx.fillStyle = style.text;
  ctx.globalAlpha = 0.78;
  ctx.font = '700 32px Amiri, serif';
  ctx.fillText('سكينة | رفيقك إلى الطمأنينة', W / 2, H - 102);
  ctx.globalAlpha = 1;
}
