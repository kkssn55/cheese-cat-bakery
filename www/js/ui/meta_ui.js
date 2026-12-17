// 상점(BM) · 가게 확장 · 아르바이트생 · 선물(출석/미션/냥패스/이벤트) · 놀이(미니게임) 화면.
import { S } from '../core/state.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import * as M from '../data/meta.js';
import * as Meta from '../game/meta.js';
import { PRODUCTS, priceLabel } from '../data/products.js';
import { img } from '../game/art.js';
import { livePuppet } from '../game/puppet.js';
import { fmt } from '../game/render.js';
import { purchase, restore, owns } from '../platform/billing.js';
import { h, coin } from './dom.js';
import { panel, toast, confirmDialog, shopLadder } from './ui.js';
import * as I from '../core/idle.js';
import { playMini, MINIGAMES } from './minigames.js';
import { decoShopPanel } from './town_edit.js';
import { rivalSection } from './rival_ui.js';

const gem = (n) => h('span', { class: 'cost' }, h('i', { class: 'gem' }), n);
const tabsEl = (items, cur, open) => h('div', { class: 'tabs' }, items.map(([id, label, dot]) =>
  h('button', { class: 'chip' + (cur === id ? ' on' : ''), 'aria-pressed': String(cur === id), 'data-tab': id, onTap: () => open(id) }, label, dot && h('i', { class: 'dot' }))));
// 선물 창 보상: 실제로 주는 것(meta.js grant)을 빠짐없이, 이름과 숫자를 함께 보인다(12-17 QA P0 '선물 모달 보상명 · 숫자').
// 숫자는 줄이지 않는다(15,000 을 15.0K 로 쓰지 않음). 아이콘은 그림(interface.css 의 .coin · .gem · .bolt · .tok)이다.
const REWARD_PARTS = [['gold', '골드', 'coin'], ['gems', '냥젤리', 'gem'], ['energy', '행동력', 'bolt'], ['token', '시즌 토큰', 'tok']];
const rewardEl = (r) => h('span', { class: 'reward' },
  ...REWARD_PARTS.filter(([k]) => r[k]).map(([k, name, ico]) =>
    h('span', { class: 'cost rw', 'data-rw': k }, h('i', { class: ico }), h('span', { class: 'rw-name' }, name), h('b', {}, r[k].toLocaleString('ko-KR')))),
  r.landmark && h('span', { class: 'cost rw', 'data-rw': 'landmark' }, h('i', { class: 'tok' }), h('span', { class: 'rw-name' }, '시즌 랜드마크')),
  r.theme && h('span', { class: 'cost rw', 'data-rw': 'theme' }, h('span', { class: 'rw-name' }, `테마 ${M.THEME_BY_ID[r.theme].name}`)));
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// ───────── 상점 ─────────
const decoTab = { tab: 'today' }; // 상점 '마을 꾸미기' 탭 안의 분류(창을 다시 그려도 유지)
const productArt = {
  starterPack: 'cheese/pose_wave', monthlyJelly: 'icons/calendar', nyanPass: 'cheese/pose_joy',
  removeAds: 'icons/check', costumeBerry: 'icons/heart', themePack: 'furniture/flower_pot',
};
export function openShop(tab = 'pack') {
  if (tab === 'deco') return decoShopPanel(decoTab, { onBack: () => openShop('pack') });
  const tabs = () => tabsEl([['pack', '추천'], ['gems', '냥젤리'], ['deco', '마을 꾸미기'], ['theme', '테마'], ['free', '무료']], tab, openShop);
  const product = (p) => h('div', { class: 'shop-card product' + (owns(p.id) ? ' owned' : '') },
    h('div', { class: 'product-head' },
      h('img', { src: p.tab === 'gems' ? 'assets/img/interface/gem.webp' : `assets/img/${productArt[p.id] || 'icons/gift'}.webp`, alt: '' }),
      h('b', {}, p.name)),
    h('p', {}, p.desc),
    owns(p.id) ? h('div', { class: 'tag' }, p.type === 'season' ? '이용 중' : '보유 중')
      : h('button', { class: 'btn', 'data-buy': p.id, 'aria-label': `${p.name} ${priceLabel(p.id)} 구매`, onTap: () => purchase(p.id, confirmDialog) }, priceLabel(p.id)));
  const themeCard = (t) => {
    const own = Meta.themeOwned(t.id), on = S.theme === t.id;
    return h('div', { class: 'shop-card' + (on ? ' owned' : '') },
      h('div', { class: 'swatch', style: { background: t.tint || '#ffe2c4' } }),
      h('b', {}, t.name),
      on ? h('div', { class: 'tag' }, '사용 중')
        : own ? h('button', { class: 'btn ghost', 'data-theme': t.id, onTap: () => Meta.setTheme(t.id) }, '적용하기')
          : t.via === 'gems' ? h('button', { class: 'btn', 'data-theme': t.id, onTap: () => Meta.buyTheme(t.id) }, gem(t.gems))
            : t.via === 'pack' ? h('button', { class: 'btn ghost', onTap: () => openShop('pack') }, '테마 팩')
              : h('button', { class: 'btn ghost', onTap: () => openEvents('pass') }, '냥패스 보상'));
  };
  const adRow = (kind, title, desc) => {
    const left = Meta.adLeft(kind);
    return h('div', { class: 'list-row' },
      h('div', {}, h('b', {}, title), h('p', {}, desc)),
      h('button', { class: 'btn', disabled: left <= 0, 'data-ad': kind, onTap: () => Meta.adReward(kind) },
        owns('removeAds') ? '바로 받기' : '광고 보기', h('small', {}, ` ${left}/${M.AD_LIMIT[kind]}`)));
  };
  panel('상점', () => h('div', {}, tabs(),
    tab === 'pack' ? h('div', { class: 'shop-grid' }, PRODUCTS.filter((p) => p.tab === 'pack').map(product))
      : tab === 'gems' ? h('div', {}, h('img', { class: 'shop-banner', id: 'jelly-banner', src: 'assets/img/ui/jelly_shop.webp', alt: '' }), h('div', { class: 'shop-grid' }, PRODUCTS.filter((p) => p.tab === 'gems').map(product)),
        h('p', { class: 'fx-line center' }, '냥젤리는 무료로도 모여요: 출석 7일 · 일일 미션 · 냥패스 무료 트랙 · 꾸미기 세트 완성 · 보상형 광고(선택)'))
        : tab === 'theme' ? h('div', { class: 'shop-grid' }, M.THEMES.map(themeCard))
          : h('div', { class: 'list' },
            adRow('gems', `젤리 ${M.AD_GEMS}개`, '하루 세 번 무료 젤리'),
            adRow('energy', `행동력 +${M.AD_ENERGY}`, '미니게임을 더 즐겨요'),
            adRow('boost', `판매 수익 ${M.BOOST_MULT}배 · ${M.BOOST_SEC / 60}분`, R.boosted(S) ? `남은 시간 ${mmss((S.boostUntil - Date.now()) / 1000)}` : '손님이 낸 돈이 두 배!')),
    h('div', { class: 'shop-foot' },
      h('button', { class: 'mini', onTap: async () => toast(`복원된 구매 ${await restore()}건`) }, '구매 복원'),
      h('span', {}, '구성품과 가격을 먼저 확인해요')),
  ), 'shop-panel');
}

// ───────── 가게 확장 ─────────
export function openExpand() {
  panel('가게 확장', () => {
    const cur = R.shopDef(S), next = R.nextShop(S);
    return h('div', { class: 'expand' },
      h('h3', {}, `지금: ${cur.name}`),
      shopLadder(),
      next ? h('div', { class: 'center' },
        h('p', { class: 'fx-line' }, `설비 최고 레벨 ${cur.stationCap} → ${next.stationCap}`),
        ((now, after) => h('p', { class: 'fx-line income-up', id: 'expand-income' }, `반자동 수입 ${I.TICK_SEC}초마다 `, coin(now.toFixed(1)), ' → ', coin(after.toFixed(1)),
          h('em', {}, ` +${Math.round((after / now - 1) * 100)}% (×${I.shopMult(cur.lv).toFixed(1)} → ×${I.shopMult(next.lv).toFixed(1)})`)))(I.tickAtShop(S, cur.lv), I.tickAtShop(S, next.lv)),
        h('p', { class: 'fx-line' }, M.HELPERS.filter((d) => d.needShop === next.lv).map((d) => d.name).join(', ') + ' 알바생을 만날 수 있어요'),
        h('button', { class: 'btn', id: 'expand-go', disabled: S.gold < next.cost, onTap: () => Meta.expandShop() }, `'${next.name}'(으)로 확장 `, coin(fmt(next.cost))))
        : h('p', { class: 'modal-msg' }, '가게가 가장 큰 단계예요. 멋져요!'));
  }, 'narrow');
}

// ───────── 아르바이트생 (수집) ─────────
/** tabs: 탭 줄을 만드는 함수(ui.js openHire) */
export function openHelpers(tabs) {
  panel('고양이 직원 모집', () => h('div', {}, tabs(),
    h('div', { class: 'shop-grid helpers' }, M.HELPERS.map((d) => {
      const own = S.helpers[d.id], locked = Meta.helperLocked(d);
      return h('div', { class: 'shop-card' + (own ? ' owned' : '') + (locked ? ' locked' : '') },
        livePuppet(img['h_' + d.id], 96) || h('img', { class: 'helper-art', src: img['h_' + d.id].src || (img['h_' + d.id].rig?.src || img['h_' + d.id]).toDataURL() }),
        h('b', {}, d.name), h('span', { class: 'role' }, d.role), h('p', {}, d.desc),
        own ? h('div', { class: 'tag' }, '근무 중')
          : locked ? h('button', { class: 'btn ghost', onTap: () => openExpand() }, `가게 ${d.needShop}단계`)
            : h('div', { class: 'col' },
              d.gold > 0 && h('button', { class: 'btn', disabled: S.gold < d.gold, 'data-helper': d.id, onTap: () => Meta.hireHelper(d.id, 'gold') }, coin(fmt(d.gold))),
              h('button', { class: 'btn pinkbtn', 'data-helper-gem': d.id, onTap: () => Meta.hireHelper(d.id, 'gems') }, gem(d.gems))));
    })),
    h('p', { class: 'fx-line center' }, `모은 알바생 ${Object.keys(S.helpers).length}/${M.HELPERS.length}`)), '', { keep: true });
}

// ───────── 선물: 출석 · 미션 · 냥패스 · 이벤트 ─────────
export function openEvents(tab = 'daily') {
  const tabs = () => tabsEl([
    ['daily', '출석 · 미션', !S.daily.attended || M.MISSIONS.some((m) => { const s = Meta.missionState(m); return s.done && !s.claimed; })],
    ['pass', '냥패스', Meta.passClaimable()], ['event', '이벤트']], tab, openEvents);
  const daily = () => h('div', {},
    h('div', { class: 'attend' }, M.ATTEND.map((r, i) => {
      const idx = Meta.attendIndex(), done = S.daily.attended ? i < (idx || M.ATTEND.length) : i < idx, today = !S.daily.attended && i === idx;
      return h('div', { class: 'day' + (done ? ' done' : '') + (today ? ' today' : ''), 'aria-current': today ? 'date' : null },
        h('small', {}, `${i + 1}일${done ? ' 완료' : today ? ' 오늘' : ''}`), rewardEl(r));
    })),
    h('div', { class: 'attend-present center' }, h('button', { class: 'btn', id: 'attend-claim', disabled: S.daily.attended, onTap: () => { const r = Meta.claimAttend(); if (r) toast(`출석 선물: ${M.rewardText(r)}`); } },
      S.daily.attended ? '내일 또 만나요' : '오늘의 출석 선물 받기'),
      h('button', { class: 'btn ok', id: 'daily-more', onTap: () => {
        document.querySelector('.event-panel .missions')?.scrollIntoView({ block: 'start' });
      } }, '미션 보기')),
    h('div', { class: 'list missions' }, M.MISSIONS.map((m) => {
      const st = Meta.missionState(m);
      return h('div', { class: 'list-row' },
        h('div', {}, h('b', {}, m.name), h('div', { class: 'bar' }, h('i', { style: { width: (st.now / m.goal) * 100 + '%' } })), h('small', {}, `${st.now}/${m.goal}`)),
        st.claimed ? h('div', { class: 'tag' }, '완료')
          : h('button', { class: 'btn', disabled: !st.done, 'data-mission': m.id, onTap: () => Meta.claimMission(m.id) }, rewardEl({ gems: m.gems, token: m.token ?? M.MISSION_TOKEN })));
    })));
  const pass = () => {
    const lv = Meta.passLevel(), prem = S.pass.premium;
    return h('div', {},
      h('img', { class: 'shop-banner', id: 'pass-banner', src: 'assets/img/ui/season_pass.webp', alt: '' }),
      h('div', { class: 'pass-head' },
        h('div', {}, h('b', {}, `시즌 ${S.pass.season} · Lv.${lv}/${M.PASS.length}`),
          h('div', { class: 'bar' }, h('i', { style: { width: (lv >= M.PASS.length ? 100 : S.pass.xp % M.PASS_XP) + '%' } })),
          h('small', {}, `빵 판매 · 미션 · 미니게임으로 경험치가 쌓여요 · ${Meta.seasonDaysLeft()}일 남음`)),
        prem ? h('div', { class: 'tag' }, '냥패스 이용 중') : h('button', { class: 'btn pinkbtn', 'data-buy': 'nyanPass', onTap: () => purchase('nyanPass', confirmDialog) }, `냥패스 열기 ${priceLabel('nyanPass')}`)),
      h('div', { class: 'pass-track' }, M.PASS.map((row, i) => {
        const open = i < lv;
        const cell = (track) => {
          const got = S.pass[track][i], can = open && !got && (track === 'free' || prem);
          return h('button', { class: `pass-cell ${track}` + (got ? ' got' : '') + (can ? ' can' : ''), disabled: !can, 'data-pass': `${track}-${i}`, onTap: () => Meta.claimPass(i, track) },
            rewardEl(row[track]), got && h('i', { class: 'check' }, '✓'), track === 'paid' && !prem && h('i', { class: 'lock' }, '잠김'));
        };
        return h('div', { class: 'pass-col' + (open ? ' open' : '') }, h('small', {}, `Lv.${i + 1}`), cell('free'), cell('paid'));
      })));
  };
  const event = () => h('div', {}, rivalSection(), h('div', { class: 'list calendar-events' }, M.EVENTS.map((e) => {
    const onNow = e.active(new Date());
    return h('div', { class: 'list-row' + (onNow ? ' live' : '') },
      h('div', {}, h('b', {}, e.name), h('p', {}, e.desc)),
      h('div', { class: onNow ? 'tag' : 'tag off' }, onNow ? '진행 중' : '예정'));
  }), h('p', { class: 'fx-line center' }, '이벤트는 계속 추가될 예정이에요')));
  panel('선물', () => h('div', {}, tabs(), tab === 'daily' ? daily() : tab === 'pass' ? pass() : event()), 'event-panel', { keep: true });
}

// ───────── 놀이: 미니게임 ─────────
export function openMini() {
  panel('놀이', () => {
    const wait = Meta.energyWait();
    return h('div', {},
      h('div', { class: 'energy-head' },
        h('span', { class: 'cost big' }, h('i', { class: 'bolt' }), `${S.energy}/${M.ENERGY_MAX}`),
        h('small', {}, wait ? `다음 회복까지 ${mmss(wait)}` : '행동력이 가득 찼어요'),
        h('button', { class: 'mini', disabled: Meta.adLeft('energy') <= 0, onTap: () => Meta.adReward('energy') }, owns('removeAds') ? `무료 충전 +${M.AD_ENERGY}` : `광고 보고 +${M.AD_ENERGY}`),
        h('button', { class: 'mini', disabled: S.energy >= M.ENERGY_MAX, onTap: () => Meta.refillEnergyWithGems() }, '가득 채우기 ', gem(M.ENERGY_GEM_COST))),
      h('div', { class: 'shop-grid' }, MINIGAMES.map((g) =>
        h('div', { class: 'shop-card' },
          h('img', { src: img[g.icon].src || img[g.icon].toDataURL() }),
          h('b', {}, g.name), h('p', {}, g.desc),
          h('small', {}, `최고 기록 ${S.mini.best[g.id] || 0}${g.unit}`),
          h('button', { class: 'btn', disabled: S.energy < M.MINI_COST, 'data-mini': g.id, onTap: () => { if (Meta.useEnergy(M.MINI_COST)) { sfx.pop(); playMini(g.id); } } },
            '시작 ', h('span', { class: 'cost' }, h('i', { class: 'bolt' }), M.MINI_COST)))))); 
  });
}
