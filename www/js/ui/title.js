// 정지 타이틀은 모델, 게임 상태, 스프라이트 모듈에 의존하지 않는다.
import { titleSeason, TITLE_SEASONS } from '../data/gpt_art2.js';

export function prepareTitle(title) {
  const season = titleSeason();
  for (const k of TITLE_SEASONS) title?.classList.toggle(k, season === k);
  layoutTitle(title, season);
}

// 1672×941 배경의 간판에서 발바닥 아래 빈칸은 x 715~1060, y 262~331.
// 배경을 따라 확대되는 상자 안에 제목을 넣어 화면 비율이 바뀌어도 간판과 함께 움직인다.
export function layoutTitle(title, season) {
  const frame = title?.querySelector('.kv-fit'), heading = title?.querySelector('h1');
  const logo = heading?.querySelector('.title-logo');
  if (!frame || !logo) return;
  frame.replaceChildren();
  // 계절 그림에는 같은 위치에 간판이 없다. 숨겨진 간판과 분리하고 왼쪽 위 안전 영역에 둔다.
  (season ? title : frame).append(heading);
  // 세로형 CI의 아래쪽 한글만 표시한다. 로딩 화면의 가로형 CI와 원본은 그대로 둔다.
  Object.assign(heading.style, season ? {
    left: 'calc(var(--sl, 0px) + 16px)', top: 'calc(var(--st, 0px) + 10px)',
    width: '26%', aspectRatio: '800 / 165', transform: 'none',
  } : {
    left: '53.2%', top: '31.5%', transform: 'translate(-50%, -50%)',
    width: '17.8%', aspectRatio: '800 / 165',
  });
  Object.assign(logo.style, { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center bottom', filter: 'none' });
  // 시작 버튼과 그림자가 홈 바에 닿는 화면에서만 최소한으로 올린다.
  const start = title.querySelector('.title-start');
  if (start) start.style.bottom = 'max(18px, calc(var(--sb, 0px) + 5px))';
}
