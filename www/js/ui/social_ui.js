// 이웃: 놀러가기(다른 가게 구경 · 좋아요) · 자랑(대표 사진/한마디) · 랭킹. 그리고 계정 연결(로그인) 유도.
import { S, saveState } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import * as O from '../game/online.js';
import { SHOP_LEVELS, THEME_BY_ID, HELPER_BY_ID } from '../data/meta.js';
import { ACCESSORIES } from '../data/cat.js';
import { img } from '../game/art.js';
import { dayState } from '../game/daynight.js';
import { fmt } from '../game/render.js';
import { h, coin } from './dom.js';
import { cheesePose } from './art_ui.js';
import { panel, modal, toast, confirmDialog, closeLive } from './ui.js';

const tabsEl = (items, cur, open) => h('div', { class: 'tabs' }, items.map(([id, label]) =>
  h('button', { class: 'chip' + (cur === id ? ' on' : ''), 'data-tab': id, onTap: () => open(id) }, label)));

/** 가게 명함 그림: 대표 사진이 없을 때 테마 색 + 고양이들로 그린다 */
function shopArt(shop, w = 320, hgt = 180) {
  if (shop.photo) return h('img', { class: 'shop-art', src: shop.photo });
  const c = h('canvas', { class: 'shop-art', width: w * 2, height: hgt * 2 }), x = c.getContext('2d');
  x.scale(2, 2);
  const tint = THEME_BY_ID[shop.theme]?.tint || '#ffd9a8';
  const bg = (dayState().isNight && img.interior_night) || img.interior; // 12-16 GPT 실내 배경(빵집 안, 밤엔 GPT 3차 밤 실내) 위에 그 가게 테마 색을 옅게
  if (bg) {
    const k = Math.max(w / bg.width, hgt / bg.height);
    x.drawImage(bg, (w - bg.width * k) / 2, (hgt - bg.height * k) / 2, bg.width * k, bg.height * k);
    x.globalAlpha = 0.22; x.fillStyle = tint; x.fillRect(0, 0, w, hgt); x.globalAlpha = 1;
  } else {
    const g = x.createLinearGradient(0, 0, 0, hgt); g.addColorStop(0, '#fff6e6'); g.addColorStop(1, tint);
    x.fillStyle = g; x.fillRect(0, 0, w, hgt);
    x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, hgt * 0.72, w, hgt * 0.28);
  }
  const draw = (im, cx, size) => { if (im) x.drawImage(im, cx - size / 2, hgt * 0.9 - size * im.height / im.width, size, size * im.height / im.width); };
  const crew = [...(shop.staff || []).map((id) => img[id]), ...(shop.helpers || []).map((id) => img['h_' + id])].slice(0, 6);
  crew.forEach((im, i) => draw(im, w * 0.5 + (i - (crew.length - 1) / 2) * 44 + (i >= crew.length / 2 ? 46 : -46), 54));
  draw(img.cheese, w / 2, 92);
  return c;
}
const shopName = (s) => `${s.name}네 ${SHOP_LEVELS[(s.shopLv || 1) - 1].name}`;

export function openSocial(tab = 'visit') {
  const tabs = () => tabsEl([['visit', '놀러가기'], ['rank', '랭킹'], ['me', '내 가게 자랑']], tab, openSocial);
  let data = null, kind = openSocial.kind || 'week';
  const load = async () => {
    data = null;
    data = tab === 'visit' ? await O.fetchNeighbors() : tab === 'rank' ? await O.fetchRanking(kind) : { likes: await O.refreshMyLikes() };
    if (live.el.isConnected) live.update();
  };
  const loading = () => h('p', { class: 'modal-msg' }, '불러오는 중…');

  const banner = () => h('img', { class: 'visit-banner', src: 'assets/img/ui/friend_visit.webp', alt: '' }); // 12-16 GPT 친구 방문
  const visit = () => !data ? h('div', {}, banner(), loading()) : h('div', {}, banner(),
    h('p', { class: 'fx-line center' }, `이웃 가게에 좋아요를 누르면 방문 선물을 받아요 · 오늘 ${O.likesLeft()}/${O.LIKE_DAILY}`),
    h('div', { class: 'shop-grid three' }, data.map((s) => h('button', { class: 'neighbor', 'data-shop': s.id, onTap: () => openVisit(s) },
      shopArt(s), h('b', {}, `${s.name}네`),
      h('small', {}, SHOP_LEVELS[(s.shopLv || 1) - 1].name, h('br'), `호감도 Lv.${s.catLv || 1} · ♥ ${fmt(s.likes || 0)}`)))));

  const rank = () => h('div', {},
    h('div', { class: 'tabs sub' },
      h('button', { class: 'mini' + (kind === 'week' ? ' on' : ''), onTap: () => { openSocial.kind = kind = 'week'; load(); live.update(); } }, '이번 주 판매왕'),
      h('button', { class: 'mini' + (kind === 'likes' ? ' on' : ''), onTap: () => { openSocial.kind = kind = 'likes'; load(); live.update(); } }, '인기 가게')),
    !O.isLinked() && h('div', { class: 'list-row live' },
      h('div', {}, h('b', {}, '랭킹에 내 가게를 올려 보세요'), h('p', {}, '계정을 연결하면 참가할 수 있어요')),
      h('button', { class: 'btn', onTap: () => openLogin('rank') }, '계정 연결')),
    !data ? loading() : h('div', { class: 'rank-list' }, data.slice(0, 50).map((r) =>
      h('button', { class: 'rank-row' + (r.me ? ' me' : ''), onTap: () => !r.me && openVisit(r) },
        h('i', { class: 'rank-no r' + Math.min(4, r.rank) }, r.rank), h('b', {}, shopName(r)),
        h('span', {}, kind === 'week' ? `빵 ${fmt(r.score)}개` : `♥ ${fmt(r.score)}`)))),
    h('p', { class: 'fx-line center' }, '판매왕은 매주 월요일에 새로 시작해요'));

  const me = () => {
    const mine = O.myShop();
    const input = h('input', { type: 'text', maxlength: 30, placeholder: '가게 한마디 (예: 갓 구운 빵 있어요)', value: S.social.msg || '', id: 'shop-msg' });
    return h('div', { class: 'me-shop' },
      h('div', { class: 'me-art' }, shopArt(mine, 380, 214), h('b', {}, shopName(mine)), h('small', {}, `받은 좋아요 ♥ ${fmt(data?.likes ?? S.social.likes ?? 0)} · 이번 주 빵 ${fmt(mine.weekSold)}개`)),
      h('div', { class: 'me-side' },
        h('h3', {}, '대표 사진'),
        S.photos.length
          ? h('div', { class: 'pick-row' }, S.photos.slice(0, 6).map((ph, i) => h('button', { class: 'pick' + (S.social.photo === ph.d ? ' on' : ''), 'data-pick': i, onTap: () => { O.setShowcase(ph.d); sfx.ding(); toast('대표 사진으로 걸었어요!'); live.update(); } }, h('img', { src: ph.d }))))
          : h('p', { class: 'fx-line' }, '사진 모드로 가게를 찍으면 대표 사진으로 걸 수 있어요'),
        S.social.photo && h('button', { class: 'mini', onTap: () => { O.setShowcase(''); live.update(); } }, '사진 내리기'),
        h('h3', {}, '가게 한마디'),
        h('div', { class: 'row left' }, input, h('button', { class: 'btn', id: 'shop-msg-ok', onTap: () => { O.setShowcase(undefined, input.value.trim()); toast('한마디를 바꿨어요'); } }, '저장')),
        !O.isLinked() && h('button', { class: 'btn pinkbtn', onTap: () => openLogin('me') }, '계정 연결하고 가게 지키기')));
  };

  const live = panel('이웃', () => h('div', {}, tabs(), tab === 'visit' ? visit() : tab === 'rank' ? rank() : me()));
  // 입력 중에는 자동 새로 그리기를 멈춘다
  const upd = live.update;
  live.update = () => { if (document.activeElement?.id !== 'shop-msg') upd(); };
  load();
}

function openVisit(s) {
  sfx.pop();
  const acc = ACCESSORIES.find((a) => a.id === s.accessory);
  const likeBtn = h('button', { class: 'btn pinkbtn', id: 'visit-like' });
  const paint = () => {
    const done = O.likedToday(s.id), left = O.likesLeft();
    likeBtn.textContent = done ? '♥ 좋아요를 남겼어요' : left > 0 ? '♥ 좋아요' : '오늘 좋아요를 다 썼어요';
    likeBtn.toggleAttribute('disabled', done || left <= 0);
  };
  likeBtn.addEventListener('pointerdown', async (e) => {
    e.stopPropagation();
    const gold = await O.likeShop(s);
    if (gold) { sfx.coin(); toast(`방문 선물로 ${fmt(gold)} 골드를 받았어요!`); s.likes = (s.likes || 0) + 1; }
    paint();
  });
  paint();
  const el = modal(
    h('h2', {}, shopName(s)),
    h('div', { class: 'visit-art' }, shopArt(s, 480, 270)),
    s.msg && h('p', { class: 'visit-msg' }, `“${s.msg}”`),
    h('p', { class: 'fx-line' }, `호감도 Lv.${s.catLv || 1}${acc && acc.id !== 'none' ? ` · ${acc.name}` : ''} · 직원 ${(s.staff || []).length}마리 · 알바생 ${(s.helpers || []).map((id) => HELPER_BY_ID[id]?.name).filter(Boolean).join(', ') || '없음'}`),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost', onTap: () => el.remove() }, '돌아가기'), likeBtn));
  el.classList.add('visit');
}

// ───────── 계정 연결 ─────────
const WHY = {
  nudge: '정든 가게, 잃어버리지 않게 지켜 둘까요?',
  rank: '계정을 연결하면 랭킹에 참가할 수 있어요',
  me: '기기를 바꿔도 우리 가게가 그대로 따라와요',
  settings: '계정을 연결하면 데이터가 안전하게 보관돼요',
};
export function openLogin(why = 'settings') {
  O.markNudged();
  const go = async (prov) => {
    try {
      const r = await O.linkAccount(prov, { confirmFn: confirmDialog });
      if (r === 'unavailable') return toast('로그인은 곧 열려요. 조금만 기다려 주세요!');
      if (r === 'cancel') return;
      el.remove();
      if (r === 'restored') { toast('저장된 가게를 불러왔어요'); setTimeout(() => location.reload(), 600); return; }
      sfx.ding(); toast(`계정 연결 완료! 젤리 ${O.LINK_REWARD.gems}개를 받았어요`);
    } catch (e) {
      O.log('error', 'link_failed', { prov, msg: e.message });
      toast('연결하지 못했어요. 잠시 후 다시 시도해 주세요');
    }
  };
  const el = modal(
    cheesePose('serve', img.cheese.src),
    h('h2', {}, `${S.cat.name}와의 추억 지키기`),
    h('p', { class: 'modal-msg' }, `${WHY[why] || WHY.settings}\n처음 연결하면 젤리 ${O.LINK_REWARD.gems}개를 드려요`),
    h('div', { class: 'login-col' },
      h('button', { class: 'btn login apple', id: 'login-apple', onTap: () => go('apple') }, 'Apple로 계속하기'),
      h('button', { class: 'btn login google', id: 'login-google', onTap: () => go('google') }, 'Google로 계속하기'),
      h('button', { class: 'mini', id: 'login-later', onTap: () => el.remove() }, '나중에 할게요')));
  el.classList.add('login');
}

/** 게스트로 어느 정도 놀았으면 하루에 한 번, 다른 창이 없을 때 부드럽게 권한다 */
export function maybeNudgeLogin(isBusy) {
  if (!S?.cat.name || isBusy() || !O.shouldNudge()) return;
  openLogin('nudge');
}

export function accountRow() {
  const linked = O.isLinked();
  return h('div', { class: 'list-row' },
    h('div', {}, h('b', {}, linked ? `${S.account.provider === 'apple' ? 'Apple' : 'Google'} 계정 연결됨` : '게스트로 플레이 중'),
      h('p', {}, linked ? '데이터가 계정에 안전하게 보관돼요' : '계정을 연결하면 기기를 바꿔도 이어서 할 수 있어요')),
    linked ? h('div', { class: 'tag' }, '연결됨') : h('button', { class: 'btn', id: 'set-login', onTap: () => { closeLive(); openLogin('settings'); } }, '계정 연결'));
}
