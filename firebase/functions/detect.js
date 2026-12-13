// 이상 플레이 감지 규칙 (순수 함수: 서버 Functions 와 테스트에서 함께 쓴다).
// prev/next = users/{uid}.sum 요약 { gold, gems, earned, sold, shopLv, catLv, paid }, dtSec = 두 저장 사이의 서버 시간 차.
// 기준은 넉넉하게 잡아 정상 플레이를 건드리지 않는다. 숫자는 운영하면서 config/live.limits 로 덮어쓴다.
const DEFAULTS = {
  goldPerSec: 4000,     // 최고 단계 가게 + 부스트 + 이벤트의 반자동 순간 수익 상한보다 넉넉하게 (tools/idle_sim.mjs)
  goldBurst: 4000000,   // 오프라인 정산(8시간 상한) 2배 + 오븐 러시 등 한 번에 들어오는 몫 (tools/idle_sim.mjs 가 최대치와 비교)
  gemsFreePerDay: 400,  // 결제 없이 하루에 모을 수 있는 젤리 상한(출석 · 미션 · 패스 · 광고 · 미니게임)
  soldPerSec: 6,
};

function detect(prev, next, dtSec, limits = {}) {
  const L = { ...DEFAULTS, ...limits }, out = [];
  if (!prev || !next) return out;
  const dt = Math.max(1, dtSec);
  const dEarned = (next.earned || 0) - (prev.earned || 0);
  const dGems = (next.gems || 0) - (prev.gems || 0);
  const dSold = (next.sold || 0) - (prev.sold || 0);
  const paidMore = (next.paid || 0) > (prev.paid || 0);

  if (dEarned > L.goldBurst + L.goldPerSec * dt) out.push({ rule: 'gold_rate', severity: 'high', value: dEarned, dt });
  if (dSold > 50 + L.soldPerSec * dt) out.push({ rule: 'sold_rate', severity: 'mid', value: dSold, dt });
  if (dGems > 0 && !paidMore && dGems > L.gemsFreePerDay * Math.max(1, dt / 86400)) out.push({ rule: 'gems_free', severity: 'high', value: dGems, dt });
  if ((next.earned || 0) < (prev.earned || 0) || (next.sold || 0) < (prev.sold || 0)) out.push({ rule: 'stat_rollback', severity: 'low', value: dEarned, dt });
  if ((next.shopLv || 1) > 5 || (next.catLv || 1) > 10 || (next.gold || 0) < 0 || (next.gems || 0) < 0) out.push({ rule: 'out_of_range', severity: 'high', value: 0, dt });
  if ((next.shopLv || 1) - (prev.shopLv || 1) > 2 && dt < 60) out.push({ rule: 'level_jump', severity: 'mid', value: next.shopLv, dt });
  return out;
}

module.exports = { detect, DEFAULTS };
