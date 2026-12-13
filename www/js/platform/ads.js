// 광고 어댑터 (구조만). 보상형 광고는 showRewarded() 하나로 통일.
// 실제 연동 시: @capacitor-community/admob 등을 설치하고 nativeRewarded() 를 채운다.
import { emit } from '../core/bus.js';
import { owns } from './billing.js';
import { isNative } from './native.js';

async function nativeRewarded(placement) {
  // TODO(광고 연동): AdMob.prepareRewardVideoAd → showRewardVideoAd, 끝까지 시청 시 true
  console.warn('[ads] 네이티브 광고 미연동:', placement);
  emit('toast', '보상형 광고는 준비 중이에요');
  return false;
}

// 개발용 브라우저 미리보기: 가짜 광고 화면을 잠깐 보여준다
function fakeAd() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'fake-ad';
    el.textContent = '광고 시청 중… (테스트)';
    document.getElementById('stage').appendChild(el);
    setTimeout(() => { el.remove(); resolve(true); }, 1500);
  });
}

/** 보상을 줘도 되면 true. 광고 제거 구매자는 광고 없이 바로 true. */
export async function showRewarded(placement) {
  if (owns('removeAds')) return true;
  return isNative() ? nativeRewarded(placement) : fakeAd();
}
