// QR은 공식 주소가 나올 때까지 빈 종이만 남긴다. 좌표는 카드 원본의 픽셀 단위.
// 기본 그림에 문자·아이콘·링크를 합성하지 않고, 미리보기 밖에서만 사용법을 알린다.
export function storeSpace(w, h, framed = true) {
  const size = Math.floor(Math.min(w, h) * .135);
  const right = framed ? .103 : .036, bottom = framed ? (w > h ? .234 : .157) : .036;
  return { x: w - size - Math.round(w * right), y: h - size - Math.round(h * bottom), size };
}

export const CARD_GUIDE = '오른쪽 아래는 QR 자리예요. 지금은 카드 코드를 사용해 주세요.';

// 공유용 자유 입력은 사용자가 공개를 선택한 경우에만 사용한다.
export function cleanCatName(name) {
  const s = String(name ?? '').normalize('NFC').trim();
  if (!s || /[0-9０-９@#＠＃.:/\\]|https?|www|\.com|kakao|insta|telegram|line/i.test(s)) return null;
  if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z ]+$/.test(s)) return null;
  const out = [...s.replace(/\s+/g, ' ')].slice(0, 8).join('').trim();
  return out || null;
}
