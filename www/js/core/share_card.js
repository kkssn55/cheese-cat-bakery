// 내 고양이 공유 카드 (기획: docs/rival-share-growth/README.md 5장)
// 기기 안에서 캔버스로 그리고 OS 공유 시트로 보낸다. 서버로 올리지 않고, 자동으로 게시하지 않으며, 공유해도 보상이 없다.
// 개인정보 없음: 카드 모델은 허용 목록으로 새로 만든다 — 계정 · UID · 결제 · 재화 · 판매량 · 시각 · 위치 필드가 아예 없다.
import { cleanCatName, storeSpace } from '../data/card_print.js';
import { SHARE_TAGS } from '../data/share_tags.js';
import { BREAD_ART } from '../data/breads.js';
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

export { cleanCatName };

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
    return `${head} ${r.win}승 ${r.draw}무 ${r.lose}패 ${tags}`;
  }
  if (m.kind === 'collection') return `${who(m)}의 포토카드 ${m.cards}/${m.cardsTotal}장 모았어요 ${tags}`;
  return `${who(m)}, 호감도 Lv.${m.level} ${m.title}${m.accessory ? ` · ${m.accessory}` : ''} ${tags}`;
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

/** 파츠를 불러오기 전과 초대장에서도 직원 대신 해당 털색 원화를 표시한다. */
export const catImagePath = coat => 'assets/img/coats/coat_' + (Object.hasOwn(COAT_BY_ID, coat) ? coat : 'cheese') + '.webp';
export const BREAD_IMAGE = { profile: 'cheese_bread', rival_win: 'strawberry_cake', collection: 'croissant' };
export const breadImagePath = (kind) => BREAD_ART[BREAD_IMAGE[kind]] || BREAD_ART.cheese_bread;

const INK = '#613928', FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
const fit = (img, boxW, boxH) => { const k = Math.min(boxW / img.width, boxH / img.height); return [img.width * k, img.height * k]; };

/** 액자 상단 리본, 하단 꽃, 오른쪽 아래 QR 여백은 인쇄하지 않는다. */
export function drawCard(ctx, m, w, h, imgs = {}) {
  const tall = h > w, blank = storeSpace(w, h);
  if (imgs.paper) ctx.drawImage(imgs.paper, 0, 0, w, h);
  if (imgs.frame) ctx.drawImage(imgs.frame, 0, 0, w, h);
  const [x, y, width, height] = tall
    ? [w * .195, h * .155, w * .61, h * .37]
    : [w * .068, h * .205, w * .387, h * .592];
  if (imgs.cat) {
    const [cw, ch] = fit(imgs.cat, width, height);
    ctx.drawImage(imgs.cat, x + (width - cw) / 2, y + height - ch, cw, ch);
  }
  if (imgs.bread) {
    const [bw, bh] = fit(imgs.bread, width * .23, height * .235);
    ctx.drawImage(imgs.bread, x + width - bw * .9, y + height - bh * .89, bw, bh);
  }
  const lines = [
    ['치즈냥 베이커리', 33, '#88452b'],
    [who(m), 69, INK],
    [[m.title, m.accessory].filter(Boolean).join(' · '), 39, '#983748'],
  ];
  if (m.kind === 'rival_win' && m.record) {
    const { win, draw, lose } = m.record;
    lines.push([`${win}승 ${draw}무 ${lose}패${m.ending ? ' · 라이벌은 친구' : ''}`, 34, '#903145']);
  }
  lines.push([`호감도 Lv.${m.level} · 포토카드 ${m.cards}/${m.cardsTotal}`, 31, INK],
    [SHARE_TAGS.slice(0, 2).map(t => '#' + t).join('  '), 28, '#87462e']);
  const gap = tall ? 23 : 19;
  const space = lines.reduce((n, [, px]) => n + px + gap, -gap);
  const scale = Math.min(w / (tall ? 820 : 1200), h * (tall ? .315 : .56) / space);
  let top = h * (tall ? .709 : .506) - space * scale / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, px, ink] of lines) {
    const cy = top + px * scale / 2, cx = w * (tall ? .5 : .659);
    const right = top + px * scale < blank.y - 10 ? w * .913 : blank.x - 15;
    const width = 2 * Math.min(right - cx, cx - w * (tall ? .1 : .476));
    let size = Math.round(px * scale);
    ctx.font = size + 'px ' + FONT;
    const measured = ctx.measureText(label).width;
    if (measured > width) {
      size = Math.floor(width * size / measured);
      ctx.font = size + 'px ' + FONT;
    }
    ctx.fillStyle = ink;
    ctx.fillText(label, cx, cy, width);
    top += (px + gap) * scale;
  }
}

/**
 * 카드 PNG dataURL. env: { createCanvas(w, h), loadImage(path) } — 브라우저 기본값은 아래 browserEnv.
 * 캔버스 PNG 라 EXIF · 위치 정보가 없다
 */
export async function renderCard(m, size = 'x', env = browserEnv()) {
  const [w, h] = CARD_SIZES[size] || CARD_SIZES.x;
  const canvas = env.createCanvas(w, h), ctx = canvas.getContext('2d');
  const load = (p) => env.loadImage(p).catch(() => null);
  const [cat, bread, frame, paper] = await Promise.all([
    env.hero || load(catImagePath(m.coat)), load(breadImagePath(m.kind)),
    env.loadFrame?.(h > w ? 'portrait' : 'panel'), env.loadFrame?.('stationery'),
  ]);
  drawCard(ctx, m, w, h, { cat, bread, frame, paper });
  return canvas.toDataURL('image/png');
}
export function browserEnv() {
  return {
    createCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
    loadFrame(key) { return this.loadImage(`assets/img/interface/${key}.webp`); },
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
