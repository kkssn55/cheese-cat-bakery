// 내 고양이 공유 카드 (기획: docs/rival-share-growth/README.md 5장)
// 기기 안에서 캔버스로 그리고 OS 공유 시트로 보낸다. 서버로 올리지 않고, 자동으로 게시하지 않으며, 공유해도 보상이 없다.
// 개인정보 없음: 카드 모델은 허용 목록으로 새로 만든다 — 계정 · UID · 결제 · 재화 · 판매량 · 시각 · 위치 필드가 아예 없다.
import { COAT_BY_ID, COATS } from '../data/coats.js';
import { ACCESSORIES, CARDS } from '../data/cat.js';
import { RIVAL_SHOP, RIVAL_BUNDLE } from '../data/rival_event.js';

export const CARD_KINDS = ['profile', 'rival_win', 'collection'];
/** X(16:9) · Threads(4:5) */
export const CARD_SIZES = { x: [1200, 675], threads: [1080, 1350] };
export const SHARE_CHANNELS = ['x', 'threads', 'share_sheet'];
/** 랜딩 주소(스토어 분기 페이지). 아직 없다(needs:human) — null 이면 링크 없이 이미지 · 문구만 */
export const SHARE_LINK_BASE = null;
export const HASHTAGS = ['치즈냥베이커리', '고양이게임'];

const ACC_NAME = Object.fromEntries([...ACCESSORIES, ...RIVAL_SHOP, ...RIVAL_BUNDLE.items].map((a) => [a.id, a.name]));

/**
 * 고양이 이름: 기본은 넣지 않는다. 넣을 때도 한글 · 영문 · 공백만, 8자까지.
 * 연락처 · 계정 · 링크처럼 보이는 것(숫자 · @ · # · 점 · 슬래시 · 콜론)이 섞이면 이름을 통째로 뺀다(일부만 지우면 우회된다)
 */
export function cleanCatName(name) {
  const s = String(name ?? '').normalize('NFC').trim();
  if (!s || /[0-9０-９@#＠＃.:/\\]|https?|www|\.com|kakao|insta|telegram|line/i.test(s)) return null;
  if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z ]+$/.test(s)) return null;
  const out = [...s.replace(/\s+/g, ' ')].slice(0, 8).join('').trim();
  return out || null;
}

const titleOf = (level, kind, rivalWin) => (kind === 'rival_win' && rivalWin ? '라이벌의 친구'
  : level >= 9 ? '전설의 집사' : level >= 6 ? '단짝 집사' : level >= 3 ? '단골 집사' : '새내기 집사');

/**
 * 카드 모델(허용 목록). opts.showName: 사용자가 켰을 때만 이름. opts.record: 라이벌 전적 { win, draw, lose }
 * 반환 객체의 키는 아래 것뿐이다(tools/rival_share_growth.test.mjs 가 본다)
 */
export function buildCardModel(S, { kind = 'profile', showName = false, record = null, ending = false } = {}) {
  if (!CARD_KINDS.includes(kind)) kind = 'profile';
  const coat = COAT_BY_ID[S.cat?.coat] ? S.cat.coat : COATS[0].id;
  const level = Math.max(1, Math.min(10, Math.floor(S.cat?.level || 1)));
  const name = showName ? cleanCatName(S.cat?.name) : null;
  const rec = record ? { win: record.win | 0, draw: record.draw | 0, lose: record.lose | 0 } : null;
  return {
    kind, coat, coatName: COAT_BY_ID[coat].name,
    name, // null 이면 '우리 <털색>'
    accessory: S.cat?.accessory && S.cat.accessory !== 'none' ? ACC_NAME[S.cat.accessory] || null : null,
    level,
    cards: Object.keys(S.cards || {}).filter((id) => CARDS.some((c) => c.id === id)).length, cardsTotal: CARDS.length,
    title: titleOf(level, kind, ending),
    record: kind === 'rival_win' ? rec : null,
    ending: kind === 'rival_win' && !!ending,
  };
}
export const MODEL_KEYS = ['kind', 'coat', 'coatName', 'name', 'accessory', 'level', 'cards', 'cardsTotal', 'title', 'record', 'ending'];

const who = (m) => (m.name ? m.name : `우리 ${m.coatName}`);
/** 공유 문구(템플릿에서만, 자유 입력 없음) */
export function shareText(m) {
  const tags = HASHTAGS.map((t) => `#${t}`).join(' ');
  if (m.kind === 'rival_win' && m.record) {
    const r = m.record;
    const head = m.ending ? `${who(m)}랑 옆 가게 라이벌을 이겼어요! 이제 친구래요` : `${who(m)}랑 옆 가게 라이벌과 맛 대결 중!`;
    return `${head} ${r.win}승 ${r.draw}무 ${r.lose}패 🧀🐱 ${tags}`;
  }
  if (m.kind === 'collection') return `${who(m)}의 포토카드 ${m.cards}/${m.cardsTotal}장 모았어요 📸 ${tags}`;
  return `${who(m)}, 호감도 Lv.${m.level} ${m.title}${m.accessory ? ` · ${m.accessory}` : ''} 🐱 ${tags}`;
}

const CAMPAIGN = { profile: 'cat_card', rival_win: 'rival_win', collection: 'collection' };
/** 랜딩 링크: 고정 주소 + 캠페인 쿼리만. 사용자 · 기기 · 초대 코드 없음. 주소가 없으면 null */
export function shareUrl(m, channel, base = SHARE_LINK_BASE) {
  if (!base) return null;
  const u = new URL(base);
  u.searchParams.set('utm_source', SHARE_CHANNELS.includes(channel) ? channel : 'share_sheet');
  u.searchParams.set('utm_medium', 'social');
  u.searchParams.set('utm_campaign', CAMPAIGN[m.kind]);
  u.searchParams.set('utm_content', `${m.kind}-${m.coat}`);
  return u.toString();
}

/** 웹 인텐트(문구 · 링크만 — 이미지는 공유 시트로) */
export function intentUrl(channel, text, url = null) {
  if (channel === 'x') {
    const q = new URLSearchParams({ text }); if (url) q.set('url', url);
    return `https://twitter.com/intent/tweet?${q}`;
  }
  if (channel === 'threads') return `https://www.threads.net/intent/post?${new URLSearchParams({ text: url ? `${text} ${url}` : text })}`;
  return null;
}

/** 털색 그림 · 빵 그림 경로(www/ 기준). 회색 태비는 전용 그림이 없어 스티커를 쓴다 */
export const catImagePath = (coat) => (coat === 'grey' ? 'assets/img/stickers/tabby_cat_grey.webp' : `assets/img/cats/${COAT_BY_ID[coat] ? coat : 'cheese'}.png`);
export const BREAD_IMAGE = { profile: 'cheese_bread', rival_win: 'strawberry_cake', collection: 'croissant' };
export const breadImagePath = (kind) => `assets/img/breads/${BREAD_IMAGE[kind] || 'cheese_bread'}.png`;

const BG = { profile: ['#ffe9c9', '#ffd0c2'], rival_win: ['#ffd9e0', '#e9d9ff'], collection: ['#e4f4d4', '#fff0c2'] };
const INK = '#7a4e36', FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

function round(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const ENDING_CHIP = '🤝 라이벌은 친구';
function chip(ctx, text, x, y, s, fill = '#fff6e6') {
  ctx.font = `${Math.round(30 * s)}px ${FONT}`;
  const w = ctx.measureText(text).width + 36 * s, h = 52 * s;
  round(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3 * s; ctx.strokeStyle = '#f0c9a0'; ctx.stroke();
  ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 18 * s, y + h / 2 + 1);
  return w;
}
const fit = (img, boxW, boxH) => { const k = Math.min(boxW / img.width, boxH / img.height); return [img.width * k, img.height * k]; };

/**
 * 카드 그리기. ctx: 2D 컨텍스트(크기 w × h), imgs: { cat, bread } 이미 읽은 그림(없으면 그리지 않음).
 * 그림 · 글자만 그린다 — 사진 · 위치 · 링크 주소는 그림에 넣지 않는다
 */
export function drawCard(ctx, m, w, h, imgs = {}) {
  const tall = h > w, s = Math.min(w / 1200, h / 675) * (tall ? 1.25 : 1);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, BG[m.kind][0]); g.addColorStop(1, BG[m.kind][1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // 흰 카드 판
  const pad = 36 * s;
  round(ctx, pad, pad, w - 2 * pad, h - 2 * pad, 44 * s); ctx.fillStyle = 'rgba(255,253,248,0.92)'; ctx.fill();
  ctx.lineWidth = 6 * s; ctx.strokeStyle = '#f3c98f'; ctx.stroke();
  // 고양이 · 빵
  const catBox = tall ? [w * 0.18, h * 0.12, w * 0.64, h * 0.42] : [w * 0.06, h * 0.16, w * 0.38, h * 0.7];
  if (imgs.cat) { const [cw, ch] = fit(imgs.cat, catBox[2], catBox[3]); ctx.drawImage(imgs.cat, catBox[0] + (catBox[2] - cw) / 2, catBox[1] + catBox[3] - ch, cw, ch); }
  if (imgs.bread) { const b = 150 * s; const [bw, bh] = fit(imgs.bread, b, b); ctx.drawImage(imgs.bread, catBox[0] + catBox[2] - bw * (tall ? 0.7 : 1), catBox[1] + catBox[3] - bh * 0.8, bw, bh); } // 가로 카드는 글자 칸을 침범하지 않게 고양이 칸 안쪽
  // 글자
  const tx = tall ? w * 0.1 : w * 0.47; let ty = tall ? h * 0.6 : h * 0.17;
  ctx.textBaseline = 'top'; ctx.fillStyle = '#c0703c'; ctx.font = `${Math.round(34 * s)}px ${FONT}`; ctx.fillText('치즈냥 베이커리', tx, ty);
  ty += 54 * s; ctx.fillStyle = INK; ctx.font = `${Math.round(72 * s)}px ${FONT}`; ctx.fillText(who(m), tx, ty);
  ty += 96 * s; ctx.fillStyle = '#b4664b'; ctx.font = `${Math.round(40 * s)}px ${FONT}`; ctx.fillText(m.title, tx, ty);
  ty += 70 * s;
  if (m.kind === 'rival_win' && m.record) {
    ctx.fillStyle = '#e0607e'; ctx.font = `${Math.round(64 * s)}px ${FONT}`;
    const rec = `${m.record.win}승 ${m.record.draw}무 ${m.record.lose}패`;
    ctx.fillText(rec, tx, ty);
    if (m.ending) {
      // 세로 여유가 없어 전적 옆에 붙이고, 자리가 모자라면 다음 줄로
      const rx = tx + ctx.measureText(rec).width + 24 * s;
      ctx.font = `${Math.round(30 * s)}px ${FONT}`;
      const fits = rx + ctx.measureText(ENDING_CHIP).width + 36 * s <= w - pad - 24 * s;
      if (fits) { chip(ctx, ENDING_CHIP, rx, ty + 8 * s, s, '#ffe3ea'); ty += 86 * s; }
      else { ty += 86 * s; chip(ctx, ENDING_CHIP, tx, ty, s, '#ffe3ea'); ty += 70 * s; }
    } else ty += 86 * s;
  }
  // 칩: 오른쪽 끝을 넘으면 다음 줄, 해시태그 줄을 침범하는 줄은 그리지 않는다
  const tagBase = h - pad - 30 * s, chipBottom = tagBase - 30 * s - 16 * s, right = w - pad - 24 * s;
  const chips = [`호감도 Lv.${m.level}`, `포토카드 ${m.cards}/${m.cardsTotal}`];
  if (m.accessory) chips.push(m.accessory);
  let cx = tx;
  for (const t of chips) {
    ctx.font = `${Math.round(30 * s)}px ${FONT}`;
    const cw = ctx.measureText(t).width + 36 * s;
    if (cx > tx && cx + cw > right) { cx = tx; ty += 66 * s; }
    if (ty + 52 * s > chipBottom) break;
    cx += chip(ctx, t, cx, ty, s) + 14 * s;
  }
  // 해시태그
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#c99a72'; ctx.font = `${Math.round(30 * s)}px ${FONT}`;
  ctx.fillText(HASHTAGS.map((t) => `#${t}`).join('  '), tx, tagBase);
}

/**
 * 카드 PNG dataURL. env: { createCanvas(w, h), loadImage(path) } — 브라우저 기본값은 아래 browserEnv.
 * 캔버스 PNG 라 EXIF · 위치 정보가 없다
 */
export async function renderCard(m, size = 'x', env = browserEnv()) {
  const [w, h] = CARD_SIZES[size] || CARD_SIZES.x;
  const canvas = env.createCanvas(w, h), ctx = canvas.getContext('2d');
  const load = (p) => env.loadImage(p).catch(() => null);
  const [cat, bread] = await Promise.all([load(catImagePath(m.coat)), load(breadImagePath(m.kind))]);
  drawCard(ctx, m, w, h, { cat, bread });
  return canvas.toDataURL('image/png');
}
export function browserEnv() {
  return {
    createCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
    loadImage: (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }),
  };
}

/**
 * 공유: 네이티브는 공유 시트(이미지 + 문구 + 링크), 브라우저는 파일 공유가 되면 navigator.share, 아니면 저장 + 인텐트 열기.
 * plugin: platform/native.js 의 plugin(이름) (주입 — 이 모듈은 브리지를 직접 고치지 않는다)
 */
export async function shareCard(m, dataUrl, channel = 'share_sheet', { plugin = () => null, base = SHARE_LINK_BASE } = {}) {
  const text = shareText(m), url = shareUrl(m, channel, base), file = `cheesecat_${m.kind}_${m.coat}.png`;
  const Filesystem = plugin('Filesystem'), Share = plugin('Share');
  if (Filesystem && Share) {
    const { uri } = await Filesystem.writeFile({ path: file, data: dataUrl.split(',')[1], directory: 'CACHE' });
    await Share.share({ title: '치즈냥 베이커리', text, ...(url ? { url } : {}), files: [uri] });
    return 'sheet';
  }
  if (typeof navigator !== 'undefined' && navigator.canShare) {
    const blob = await (await fetch(dataUrl)).blob(), f = new File([blob], file, { type: 'image/png' });
    if (navigator.canShare({ files: [f] })) { await navigator.share({ text: url ? `${text} ${url}` : text, files: [f] }); return 'web'; }
  }
  const a = document.createElement('a'); a.href = dataUrl; a.download = file; a.click();
  const intent = intentUrl(channel, text, url);
  if (intent) window.open(intent, '_blank', 'noopener');
  return 'download';
}
