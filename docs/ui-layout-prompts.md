# UI 교체용 원화 지시와 검수 기록

대상 앱 `com.studioashbell.cheesecatbakery` · 배치 1 · 2026-12-17

## 공통 지시

① 따뜻한 파스텔 유지 · ② 내부 면적 깨끗하게 · ③ 장식 절제 · ④ 대비 4.5 재측정 · ⑤ 640·852 스크린샷 검수

글자, 숫자, 얼굴과 안내선은 원화에 그리지 않는다. 실제 한글, 통화, 선택 상태와 긴 가격은 앱이 표시한다. 리본과 스티치는 바깥에 둔다. 숫자와 이름을 시트 가장자리에 밀어내는 장식은 생략한다. 재화바와 트레이가 캐릭터보다 먼저 눈에 띄면 채도와 선을 줄인다.

다음 두 문단을 각 시트 규격 앞에 붙인다. 첫 네 시트는 공통 검수 문단 확정 전에 제작해 같은 기준으로 소급 검사했다. 상점 카드부터 두 문단을 함께 사용한다.

Original production ready isolated 2D game UI sprite sheet for Cheese Cat Bakery, a cozy Korean cat bakery. Drawn by a gentle children's book colored pencil illustrator. A fresh signature design with milky vanilla paper, peaches and butter, dusty apricot, soft sage, biscuit and strawberry, sparse hand sewn running stitch and tiny wheat sprig details near edges, light even warm cocoa wax-pencil contours, subtle visible pastel pencil strokes and flecks at final scale, sweet but refined and instantly legible. Rounded forms, deliberately simple silhouettes, unobtrusive detail, NO gradients, harsh black, gloss, metallic bevels, neon, 3D, shine, plastic, photorealism, vector sterility, glow, white sticker keylines, shadows outside the art, or simulated checkerboard. Tiny details and natural paper fiber only. Every element is an individual sprite viewed perfectly straight from front, horizontally level, no rotation, no perspective. NO lettering or text whether real or invented, no numbers, logos or watermarks, no captions, no inset labels. No characters or faces on bread. The deliberately blank label areas are continuous opaque very light vanilla paper. Transparent empty canvas outside of each sprite. All elements are completely IN FRAME, with transparent air gaps between objects and around the entire sheet for cropping. No other objects or decorations in the gaps.

Five mandatory art and acceptance rules (production instructions only, never draw or typeset them): 1. Retain a warm, soft pastel vanilla and peach crayon palette. 2. Keep all central printing and image areas clean, bright and internally unmarked. 3. Use restrained decorations only on the outer edges, away from text, numerals, faces and touch controls. 4. Leave bright calm empty fields for live cocoa text that will be remeasured against the final in-game image at 4.5:1 contrast or higher, with 14:1 required on the existing large decoration tabs. 5. Design for manual screenshot inspection of the actual integrated application at 640 by 360 and 852 by 393 landscape with safe insets. Do not include simulated screenshots, guides, typography or any of these instructions on the sheet.

## 판정과 재현

[원화](../art/gpt/layout) 5장과 [재단 좌표](../tools/layout_sources.mjs)로 재화바 3, 버튼 8, 패널·앨범 2, 트레이·탭·순위 행 4, 상품 카드 4개를 배포한다. 시트에 여분이 있어도 실제로 연결한 21개만 센다. 원본 PNG는 웹 번들에 넣지 않는다.

```sh
node tools/layout_sheets.mjs --check
LAYOUT_SHOTS=./layout-review npm test -- --serial interface_test
```

내보내기가 필요할 때만 `node tools/layout_sheets.mjs`를 실행한다. 예전 원화에서 전체 UI를 재단했다면 이 명령을 마지막에 실행하고 원본과 일치하는지 다시 검사한다.

| 기준 | 검사 방법 | 배치 1 측정 |
| --- | --- | --- |
| 따뜻한 파스텔 | 인쇄 영역에서 따뜻하고 옅은 색이 95% 이상인지 검사 | 최저 99.2% |
| 깨끗한 내부 | 밝고 불투명한 픽셀 98% 이상, 휘도 95·5백분위 차 18 이내 | 25영역, 밝은 면 최저 99.3% |
| 장식 절제 | 불투명 면의 진한 색 비율 35% 이하, 리본·숫자 겹침 육안 확인 | 최대 33.3%, 아래 8장 확인 |
| 대비 | 실제 배경에서 4.5 이상, 기존 1280 꾸미기 탭 14 이상 | 224줄 최저 5.12, 해당 탭 최저 15.25 |
| 화면 검수 | 가로 640×360·852×393 원본 크기 확인, 두 폭 모두 관계된 화면을 촬영 | 8장, 버튼 1,116회 최저 44px, 트레이 49.9px |

[검사 코드](../tools/layout_qa.mjs)의 색 범위는 튀는 시트를 찾는 보조 기준이다. [화면 검사](../tools/interface_test.mjs)에서 실제 글자와 배경을 다시 측정한다. 원화 검수와 실기기·재미 판정은 따로 남긴다.

| 실제 화면 | 640×360 · 최저 대비 | 852×393 · 최저 대비 | 육안 확인 |
| --- | --- | --- | --- |
| 본점 | [6.11](screenshots/ui_layout/main_640.webp) | [6.12](screenshots/ui_layout/main_852.webp) | 재화 수치와 아이콘이 분리되고 치즈의 얼굴이 보임 |
| 마을 꾸미기 | [8.43](screenshots/ui_layout/tray_640.webp) | [8.41](screenshots/ui_layout/tray_852.webp) | 장식 탭 밑줄과 가격, 양쪽 넘김 버튼이 보임 |
| 상점 | [6.18](screenshots/ui_layout/shop_640.webp) | [6.19](screenshots/ui_layout/shop_852.webp) | 세 상품의 이름과 가격이 리본·테두리 안쪽에 들어옴 |
| 내 고양이 카드 | [8.36](screenshots/ui_layout/share_640.webp) | [8.36](screenshots/ui_layout/share_852.webp) | 이름과 방향을 읽을 수 있고 닫기가 맨 오른쪽에 있음 |

## 시트 규격

### wallet.png

Portrait sheet. EXACTLY THREE separate long horizontal calm HUD currency bars, stacked as three even rows, centered, equal size, each around 3.3 times as wide as tall. Three thin cream slightly rounded milk-paper lozenges, almost full canvas width. The leftmost quarter of each includes a generous iconic badge overlapping the left end, center of the rest MUST be completely empty clean pale ivory for overlaying two lines of dark digits. The right tips are rounded, the fine hand-stitched border very close to edges. The 3 rows tell one story.
Top row soft caramel seam, an unshiny warm honey biscuit-coin embossed with a paw print, tiny oat leaves tucked beneath it on left. Keep entire center and right blank.
Middle row muted lilac seam. Left badge is translucent soft strawberry pink jelly in the shape of a two-eared cat silhouette without face cradled by a tiny lilac gingham wrapper, on the far right only of this middle row an individual tiny butter-yellow round attached plus (+) button within the end margin.
Bottom row blush peach seam, on left a plump pink red heart-shaped felt patch with tiny sage leaf. Keep entire center and right blank.
All three silhouettes, simple soft seams, restrained color and generous white space let the player see a cat behind the HUD. No additional bows or badges. Color pencil stroke on paper with a tastefully soft crayon grain. Blank ivory interiors absolutely opaque.

### buttons.png

WIDE sprite sheet EXACTLY EIGHT hand-sewn bakery fabric buttons. Grid 2 ROWS x 4 COLUMNS, 4 buttons in each row, same size and silhouette. Each button is a wide rounded rectangular little cushion almost 1.65 times as wide as tall (including decoration), with a low arch at top center featuring an embroidered tiny flour-paw print and two short matching sideways ribbon loops, all this decoration on the TOP 22% above the main body. The big LOWER cushion surface completely empty in a very light tint, room for ink lettering which will be added later. Tiny stitch seam hugging outer edge. Tactile handmade, sweet and quiet.
Columns left to right 1 strawberry milk rose pink; 2 honey butter pale warm yellow; 3 pistachio mint green; 4 apricot biscuit peach.
TOP ROW normal buttons: calm pale ice cream colors, very light interior, with a thin soft darker tint lip underneath.
BOTTOM ROW pressed states of the same four buttons, same colors located under their match with slightly stronger warm color, subtle hand-shaded inset rims and low profile lower edge, still a large almost-white area in each middle. No extra art. Identical alignment, visible gaps in entire grid.

### trays.png

Landscape 3:2 design sheet. EXACTLY FIVE pieces laid out as THREE ROWS:
1. TOP ROW: ONE very long horizontal bakery inventory tray banner (width 5.2 times height), warm oatmeal vanilla soft linen placemat with rounded corners, slim gingham folded dusty peach hem on the bottom, fine stitches along outer edges, tiny little fresh green sage leaf and wheat tucked in the two outermost corners. Calming center is UNINTERRUPTED empty ivory paper with no compartments, dividers, or icons. Entire top edge flat.
2. MIDDLE ROW: ONE different very long horizontal tray of similar size, butter and cream with a short simple pale blush gingham striped scalloped bakery awning trim on the very top edge, one small paw emblem on either outer end, all within 5% width. Interior blank, no slots, no other illustration.
3. BOTTOM ROW: THREE isolated much smaller pieces spaced in a row. At left a blank SQUARE little cream inventory slot with broadly rounded corners and a delicate cocoa running stitch inset near the edge, with no design in it. At middle and right a pair of matching softly rounded ivory cat-shaped tab plates, each a wide squarish pillow with tiny rounded ears rising on the two upper corners only, mostly rectangular, no face or facial features. Middle one is ivory milk paper with muted biscuit edging. Right one is the same silhouette having a light pink and gold double seam around it and very pale buttercream center to show selection. All three CENTERS clean almost white from edge to edge, no design inside. Do not make the cat plates heads or figures; they are blank tabs. All items different, symmetrical, strictly flat. Space the rows out with 5% clear gutters.

### papers.png

SQUARE-ish or slightly taller sprite atlas with exactly TWO large WIDE rectangular writing papers one above the other. Each shape fills almost the full width with a wide landscape aspect ratio about 1.8:1. No other items. A clear strip of transparent air separates the two separate sheets. The game will place its text and lists on this art so let the interior from 5% to 95% horizontally, 12% to 94% vertically be unbroken luminous cream paper, near-white buttercream, hardly any texture. Both have round corners and a delicate hand-sewn broken stitch line within a finely drawn apricot-brown outline. Tiny handmade details exclusively on the narrow outside edge.
Top rectangle is the main bakery menu writing paper. Very slim pastel coral pink piping rim around the paper. A SINGLE doll-size flat peach ribbon bow with two narrow loops and a tiny embossed paw button over the top center edge, very small (less than 11 percent of width, bottom of bow AT MOST 9 percent down the page). Tiny butter daisies on the far lower corners, each less than 4 percent of width. No other ornament.
Bottom rectangle is the photo album paper, similar shape but a fine muted butter yellow binding with hints of mint stitching, tiny pair of miniature golden stars and a cream star at the outside top center edge, small folded fabric corner patches at bottom left and right. No rings or spine. Entire paper of both sprites VERY bright light cream for perfect text contrast. Mimic the graphite and stitched paper look of the attached sample of buttons, but NO buttons, no extra paw marks inside, no separate objects. 2 items only, each completely shown, no overlap.

### shop_cards.png

Landscape sprite atlas of exactly FOUR shop product card background sprites in ONE horizontal row, left to right, four equal-size TALL PORTRAIT cards. Tall rectangles, aspect about 0.68 width to height, with round corners, and a title decoration at their very top. A small clear air gap between all four cards, no other objects. Full cards inside the canvas.
Each sprite is a very light warm ivory card bound with the thinnest stitched colored border. A tiny gingham ribbon with a single motif centered at the TOP EDGE of each card. The motif and bow must stay within top 13 percent of card height. Below that an absolutely empty open uninterrupted paper field. From 13 percent through 70 percent of height it is BLANK, no shapes or cutouts, no horizontal lines, no inner box. Across the BOTTOM OF EACH card there is ONE little very wide rounded smiling-edge price LABEL, inset low on card, 16 to 85 percent of width and from 73 to 94 percent of height, with a tiny sewn running stitch edging and completely blank pale vanilla interior. This empty price label is crucial and on every card. No tag hole. Thin subtle gingham hem along the lowest 3 percent; nothing else. Very little decoration, no dangling bows or ornaments on the sides, no stars inside the blank writing areas, plenty of room to typeset a price later.
1) strawberry pink edge with tiny paw rosette above. 2) butter-yellow edge with tiny chef cap above. 3) mint edge with tiny sage sprig above. 4) light lavender pink edge with tiny coral heart above. All centers very bright white cream. Use the reference only for the crayon stroke, color palette and restrained papery texture. Tall upright shop cards with tiny integrated blank price tag near bottom, NOT buttons, no words.
