// 내 고양이 공유 카드 (기획: docs/rival-share-growth/README.md 5장)
// 기기 안에서 캔버스로 그리고 OS 공유 시트로 보낸다. 서버로 올리지 않고, 자동으로 게시하지 않으며, 공유해도 보상이 없다.
// 개인정보 없음: 카드 모델은 허용 목록으로 새로 만든다 — 계정 · UID · 결제 · 재화 · 판매량 · 시각 · 위치 필드가 아예 없다.
import { SHARE_TAGS } from '../data/share_tags.js';
import { COAT_BY_ID, COATS } from '../data/coats.js';
import { ACCESSORIES, CARDS } from '../data/cat.js';
import { RIVAL_EVENT, RIVAL_SHOP, RIVAL_BUNDLE } from '../data/rival_event.js';
import { cardCode, CAMPAIGN, INBOUND_KINDS, INBOUND_SOURCES, SHARE_LINK_BASE } from '../data/growth.js';

export const CARD_KINDS = INBOUND_KINDS;
/** X(16:9) · Threads(4:5) */
export const CARD_SIZES = { x: [1200, 675], threads: [1080, 1350] };
export const SHARE_CHANNELS = INBOUND_SOURCES;
export { SHARE_LINK_BASE };
export { SHARE_TAGS as HASHTAGS };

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

function cardRecord(record) {
  if (!record) return null;
  const { win, draw, lose } = record;
  if (![win, draw, lose].every((v) => Number.isInteger(v) && v >= 0) || win + draw + lose > RIVAL_EVENT.days) return null;
  return { win, draw, lose };
}

/**
 * 카드 모델(허용 목록). opts.showName: 사용자가 켰을 때만 이름. opts.record: 라이벌 전적 { win, draw, lose }
 * 반환 객체의 키는 아래 것뿐이다(tools/rival_share_growth.test.mjs 가 본다)
 */
export function buildCardModel(S, { kind = 'profile', showName = false, record = null, ending = false } = {}) {
  if (!CARD_KINDS.includes(kind)) kind = 'profile';
  const coat = COATS.some((c) => c.id === S.cat?.coat) ? S.cat.coat : COATS[0].id;
  const level = Math.max(1, Math.min(10, Math.floor(S.cat?.level) || 1));
  const name = showName === true ? cleanCatName(S.cat?.name) : null;
  return {
    kind, coat, coatName: COAT_BY_ID[coat].name,
    name, // null 이면 '우리 <털색>'
    accessory: typeof S.cat?.accessory === 'string' && Object.hasOwn(ACC_NAME, S.cat.accessory) && S.cat.accessory !== 'none' ? ACC_NAME[S.cat.accessory] : null,
    level,
    cards: Object.keys(S.cards || {}).filter((id) => CARDS.some((c) => c.id === id)).length, cardsTotal: CARDS.length,
    title: titleOf(level, kind, ending === true),
    record: kind === 'rival_win' ? cardRecord(record) : null,
    ending: kind === 'rival_win' && ending === true,
  };
}
export const MODEL_KEYS = ['kind', 'coat', 'coatName', 'name', 'accessory', 'level', 'cards', 'cardsTotal', 'title', 'record', 'ending'];

const who = (m) => (m.name ? m.name : `우리 ${m.coatName}`);
/** 공유 문구(템플릿에서만, 자유 입력 없음) */
export function shareText(m) {
  const tags = SHARE_TAGS.map((t) => `#${t}`).join(' ');
  if (m.kind === 'rival_win' && m.record) {
    const r = m.record;
    const head = m.ending ? `${who(m)}랑 옆 가게 라이벌을 이겼어요! 이제 친구래요` : `${who(m)}랑 옆 가게 라이벌과 맛 대결 중!`;
    return `${head} ${r.win}승 ${r.draw}무 ${r.lose}패 🧀🐱 ${tags}`;
  }
  if (m.kind === 'collection') return `${who(m)}의 포토카드 ${m.cards}/${m.cardsTotal}장 모았어요 📸 ${tags}`;
  return `${who(m)}, 호감도 Lv.${m.level} ${m.title}${m.accessory ? ` · ${m.accessory}` : ''} 🐱 ${tags}`;
}

const channelFor = (channel) => SHARE_CHANNELS.includes(channel) ? channel : 'share_sheet';
/** 랜딩 주소에 남은 쿼리와 프래그먼트는 버린다. 등록 전에는 공개 카드 코드만 문구로 전달한다. */
export function shareUrl(m, channel, base = SHARE_LINK_BASE, now = Date.now()) {
  if (!base) return null;
  let u;
  try { u = new URL(base); } catch { return null; }
  const source = channelFor(channel), code = cardCode(m, source, now);
  if (!code || u.protocol !== 'https:' || u.username || u.password) return null;
  u.search = ''; u.hash = '';
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', 'social');
  u.searchParams.set('utm_campaign', CAMPAIGN[m.kind]);
  u.searchParams.set('utm_content', `${m.kind}-${m.coat}`);
  u.searchParams.set('code', code);
  return u.toString();
}

/** 시트, 웹 인텐트, 복사가 같은 문구를 쓴다. 이름은 동의한 이미지에만 쓰고 URL과 본문에서는 뺀다. */
export function sharePayload(m, channel = 'share_sheet', base = SHARE_LINK_BASE, now = Date.now()) {
  const source = channelFor(channel), code = cardCode(m, source, now);
  if (!code) throw new TypeError('카드 정보를 확인해 주세요');
  const level = Math.max(1, Math.min(10, Math.floor(m.level) || 1));
  const text = shareText({
    kind: m.kind, coatName: COAT_BY_ID[m.coat].name, level, title: titleOf(level, m.kind, m.ending === true),
    accessory: Object.values(ACC_NAME).includes(m.accessory) ? m.accessory : null,
    cards: Math.max(0, Math.min(CARDS.length, m.cards | 0)), cardsTotal: CARDS.length,
    record: cardRecord(m.record), ending: m.ending === true,
  });
  return { text: text + '\n치즈냥 베이커리 · 첫 이름 짓기에서 카드 코드 ' + code + ' 입력', code, url: shareUrl(m, source, base, now) };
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
  ctx.fillText(SHARE_TAGS.slice(0, 2).map((t) => `#${t}`).join('  '), tx, tagBase);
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
export async function shareCard(m, dataUrl, channel = 'share_sheet', { plugin = () => null, base = SHARE_LINK_BASE, now = Date.now() } = {}) {
  const { text, url } = sharePayload(m, channel, base, now), file = `cheesecat_${m.kind}_${m.coat}.png`;
  if (!dataUrl?.startsWith('data:image/png;base64,')) throw new TypeError('미리보기가 필요해요');
  const cancelled = (e) => e?.name === 'AbortError' || /cancel(?:ed|led)/i.test(e?.message);
  try {
    const Filesystem = plugin('Filesystem'), Share = plugin('Share');
    if (Filesystem && Share) {
      const { uri } = await Filesystem.writeFile({ path: file, data: dataUrl.split(',')[1], directory: 'CACHE' });
      await Share.share({ title: '치즈냥 베이커리', text, ...(url ? { url } : {}), files: [uri] });
      return 'sheet';
    }
  } catch (e) { if (cancelled(e)) return 'cancel'; }
  try {
    if (globalThis.navigator?.canShare && navigator.share) {
      const blob = await (await fetch(dataUrl)).blob(), f = new File([blob], file, { type: 'image/png' });
      const data = { text: url ? `${text} ${url}` : text, files: [f] };
      if (navigator.canShare(data)) { await navigator.share(data); return 'web'; }
    }
  } catch (e) { if (cancelled(e)) return 'cancel'; }
  // 공유 기능이 없거나 전송이 실패했을 때만 저장을 시도한다. 사용자가 취소했으면 여기까지 오지 않는다.
  const a = document.createElement('a'); a.href = dataUrl; a.download = file; a.click();
  const intent = intentUrl(channel, text, url);
  if (intent) window.open(intent, '_blank', 'noopener,noreferrer');
  return 'download';
}
