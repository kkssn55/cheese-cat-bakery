#!/usr/bin/env python3
"""
치즈냥 베이커리 (com.studioashbell.cheesecatbakery)
Capacitor / Android / iOS 문서 · 템플릿 · 앱 코드 통합 정적 검증 스크립트.

사용법:
  # 1) 현재 저장소(docs/ + 앱 코드) strict 검증 (CI 기본 실행)
  python3 docs/scripts/verify-mobile-setup.py

  # 2) 다른 워크트리/경로 대상 검증
  python3 docs/scripts/verify-mobile-setup.py --repo-dir /path/to/worktree

  # 3) 알려진 코드 불일치를 경고로만 출력하는 감사 모드
  python3 docs/scripts/verify-mobile-setup.py --audit-only
"""

from __future__ import annotations

import argparse
import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

DOC_BUNDLE_ID = "com.studioashbell.cheesecatbakery"
FORBIDDEN_OLD_IDS = ["com.cheesecatbakery.app", "com.cheesecatbakery"]
GAME_DESIGN_DOCS = {"3D_PROPS.md", "DESIGN.md", "FIREBASE.md"}
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"

SCRIPT_REPO_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = SCRIPT_REPO_ROOT
DOCS_DIR = SCRIPT_REPO_ROOT / "docs"
TEMPLATES_DIR = DOCS_DIR / "templates"


def ok(msg: str) -> None:
    print(f"[PASS] {msg}")


def warn(msg: str) -> None:
    print(f"[WARN] {msg}")


def info(msg: str) -> None:
    print(f"[INFO] {msg}")


def fail(msg: str, errors: list[str]) -> None:
    print(f"[FAIL] {msg}")
    errors.append(msg)


def resolve_expected_bundle_id(target_root: Path) -> str:
    """코드가 기준이다: capacitor.config.json 의 appId 를 읽어 기준 ID 로 사용하되 문서 기준과 대조한다."""
    cfg_path = target_root / "capacitor.config.json"
    if cfg_path.exists():
        data = json.loads(cfg_path.read_text(encoding="utf-8"))
        return data.get("appId", DOC_BUNDLE_ID)
    return DOC_BUNDLE_ID


# ── 1. docs/templates & docs/*.md 검증 ─────────────────────────────────────

def check_capacitor_config_template(expected_id: str, errors: list[str]) -> None:
    src = TEMPLATES_DIR / "capacitor.config.ts.example"
    if not src.exists():
        fail(f"Missing {src}", errors)
        return
    text = src.read_text(encoding="utf-8")

    with tempfile.TemporaryDirectory() as tmp:
        mts = Path(tmp) / "capacitor.config.mts"
        cleaned = re.sub(r"^import\s+type\s+.*?;\s*$", "", text, flags=re.MULTILINE)
        cleaned = cleaned.replace(": CapacitorConfig", "")
        mts.write_text(cleaned, encoding="utf-8")

        eval_script = (
            f"import cfg from {json.dumps(mts.as_uri())}; "
            "console.log(JSON.stringify(cfg));"
        )
        res = subprocess.run(
            ["node", "--input-type=module", "-e", eval_script],
            capture_output=True,
            text=True,
            check=True,
        )
        cfg = json.loads(res.stdout)

    assert cfg["appId"] == expected_id, f"Unexpected appId: {cfg['appId']} != {expected_id}"
    assert cfg["appName"] == "치즈냥 베이커리"
    assert cfg["webDir"] in ("www", "dist"), f"Unexpected webDir: {cfg['webDir']}"
    assert cfg["server"]["androidScheme"] == "https"
    assert cfg["android"]["webContentsDebuggingEnabled"] is False
    assert cfg["ios"]["contentInset"] == "never"
    assert cfg["ios"]["scrollEnabled"] is False
    assert cfg["ios"]["allowsLinkPreview"] is False
    assert cfg["plugins"]["SplashScreen"]["launchAutoHide"] is False
    assert cfg["plugins"]["SplashScreen"]["splashFullScreen"] is True
    assert cfg["plugins"]["StatusBar"]["overlaysWebView"] is True
    ok(f"capacitor.config.ts.example 구문 실행 및 스키마 검증 (webDir={cfg['webDir']}, prod 기본값)")


def check_android_manifest_template(expected_id: str, errors: list[str]) -> None:
    path = TEMPLATES_DIR / "AndroidManifest.snippet.xml"
    tree = ET.parse(path)
    root = tree.getroot()
    if root.attrib.get("package") != expected_id:
        fail(f"AndroidManifest.snippet.xml package mismatch: {root.attrib.get('package')}", errors)
        return

    perms = [el.attrib.get(f"{ANDROID_NS}name") for el in root.findall("uses-permission")]
    assert "android.permission.INTERNET" in perms
    assert "android.permission.ACCESS_NETWORK_STATE" in perms
    for forbidden in [
        "android.permission.CAMERA",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.READ_CONTACTS",
        "android.permission.RECORD_AUDIO",
    ]:
        assert forbidden not in perms, f"Disallowed permission found: {forbidden}"

    app = root.find("application")
    assert app is not None and app.attrib.get(f"{ANDROID_NS}hardwareAccelerated") == "true"
    act = app.find("activity")
    assert act is not None
    assert act.attrib.get(f"{ANDROID_NS}screenOrientation") == "sensorLandscape"
    assert act.attrib.get(f"{ANDROID_NS}hardwareAccelerated") == "true"
    ok("AndroidManifest.snippet.xml XML 유효성 · 패키지 ID · sensorLandscape · 최소 권한 검증")


def check_ios_plist_templates(expected_id: str, errors: list[str]) -> None:
    info_path = TEMPLATES_DIR / "Info.plist.snippet.xml"
    with info_path.open("rb") as f:
        info_plist = plistlib.load(f)
    assert info_plist["CFBundleIdentifier"] == expected_id
    assert info_plist["ITSAppUsesNonExemptEncryption"] is False
    assert info_plist["UIRequiresFullScreen"] is True
    expected_orient = [
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
    ]
    assert info_plist["UISupportedInterfaceOrientations"] == expected_orient
    assert info_plist["UISupportedInterfaceOrientations~ipad"] == expected_orient
    assert info_plist.get("NSUserTrackingUsageDescription", "").strip() != ""
    assert info_plist.get("GADApplicationIdentifier", "").startswith("ca-app-pub-")
    assert len(info_plist.get("SKAdNetworkItems", [])) >= 1
    ok("Info.plist.snippet.xml plist 유효성 · 번들 ID · 가로형 전용 · ATT/AdMob 검증")

    priv_path = TEMPLATES_DIR / "PrivacyInfo.xcprivacy"
    with priv_path.open("rb") as f:
        priv = plistlib.load(f)
    api_types = priv.get("NSPrivacyAccessedAPITypes", [])
    assert any(
        a.get("NSPrivacyAccessedAPIType") == "NSPrivacyAccessedAPICategoryUserDefaults"
        and "CA92.1" in a.get("NSPrivacyAccessedAPITypeReasons", [])
        for a in api_types
    ), "Missing UserDefaults CA92.1 declaration"
    collected = {d.get("NSPrivacyCollectedDataType") for d in priv.get("NSPrivacyCollectedDataTypes", [])}
    for req_type in [
        "NSPrivacyCollectedDataTypeUserID",
        "NSPrivacyCollectedDataTypePurchaseHistory",
        "NSPrivacyCollectedDataTypeCrashData",
        "NSPrivacyCollectedDataTypePerformanceData",
    ]:
        assert req_type in collected, f"Missing privacy data type: {req_type}"
    ok("PrivacyInfo.xcprivacy plist 유효성 · CA92.1 · Auth/IAP/Crash 데이터 선언 검증")

    exp_path = TEMPLATES_DIR / "ExportOptions.plist"
    with exp_path.open("rb") as f:
        exp = plistlib.load(f)
    assert exp["method"] == "app-store-connect"
    assert exp["destination"] == "export"
    ok("ExportOptions.plist plist 유효성 · 안전한 기본값(destination=export) 검증")


def check_keystore_properties() -> None:
    path = TEMPLATES_DIR / "keystore.properties.example"
    kv: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        k, v = line.split("=", 1)
        kv[k.strip()] = v.strip()
    for req in ("storeFile", "storePassword", "keyAlias", "keyPassword"):
        assert req in kv and kv[req], f"Missing key in keystore.properties.example: {req}"
    ok("keystore.properties.example 키/값 구문 검증")


def check_cross_doc_consistency(expected_id: str, errors: list[str]) -> None:
    md_files = sorted(DOCS_DIR.glob("*.md"))
    assert len(md_files) >= 5, "Expected at least 5 markdown docs in docs/"

    for path in list(DOCS_DIR.rglob("*")):
        if not path.is_file() or path.name == Path(__file__).name:
            continue
        if path.suffix.lower() not in (".md", ".xml", ".plist", ".xcprivacy", ".example", ".json", ".txt"):
            continue
        txt = path.read_text(encoding="utf-8")
        for old_id in FORBIDDEN_OLD_IDS:
            if old_id in txt:
                fail(f"Forbidden old placeholder ID '{old_id}' in {path}", errors)
        if 'screenOrientation="portrait"' in txt:
            fail(f"Leftover portrait orientation in {path}", errors)
        if "<string>UIInterfaceOrientationPortrait</string>" in txt:
            fail(f"Leftover iOS portrait orientation in {path}", errors)

    for md in md_files:
        if md.name in GAME_DESIGN_DOCS:
            continue
        txt = md.read_text(encoding="utf-8")
        if expected_id not in txt:
            fail(f"Expected bundle ID '{expected_id}' missing in {md.name}", errors)
        for m in re.finditer(r"\]\((\./[^)#]+)\)", txt):
            target = (md.parent / m.group(1)).resolve()
            if not target.exists():
                fail(f"Broken relative link '{m.group(1)}' in {md.name}", errors)

    cap_txt = (DOCS_DIR / "capacitor-setup.md").read_text(encoding="utf-8")
    assert "viewport-fit=cover" in cap_txt
    assert "safe-area-inset-left" in cap_txt

    # 2026-12-13 스타일 기준: 파스텔은 아이콘만, 점눈/작은 동공, 큰 눈알 금지, 매끈한 텍스처, 쇠맛/AI티 금지
    icon_txt = (DOCS_DIR / "icon-splash-spec.md").read_text(encoding="utf-8")
    assert "전체를 파스텔톤으로 고정하지 않습니다" in icon_txt
    assert "아이콘만 파스텔톤" in icon_txt
    assert "큰 눈알 금지" in icon_txt and "매끈한 텍스처" in icon_txt
    assert "1920 × 1080" in icon_txt and "2868 × 1320" in icon_txt

    ok("전 문서 번들 ID 일관성 · 가로형 고정 · Safe Area · 스타일 규칙(아이콘만 파스텔/점눈/매끈한 텍스처) · 상대 링크 검증")


def check_metadata_limits() -> None:
    # Verify exact store character limits for our Korean and English drafts
    meta_txt = (DOCS_DIR / "store-metadata-privacy.md").read_text(encoding="utf-8")
    ko_checks = [
        ("KO Title", "치즈냥 베이커리", 30),
        ("KO Subtitle", "내 고양이와 키우는 3D 교감 힐링 빵집", 30),
        ("KO Short Desc", "귀여운 아기 치즈냥을 3D로 쓰다듬고 알바생과 함께 느긋하게 키우는 가로형 힐링 고양이 베이커리 타이쿤!", 80),
        ("KO Promo Text", "따뜻한 2.5D 반자동 베이커리 꾸미기와 3D 교감 쓰다듬기, 원할 때만 즐기는 1분 오븐 러시 미니게임까지! 강제 광고 없이 내 속도대로 나만의 치즈냥을 키워보세요.", 170),
        ("KO Keywords", "고양이,타이쿤,베이커리,빵집,힐링게임,고양이키우기,육성,방치형,치즈냥,캣맘,3D교감,인테리어,미니게임", 100),
    ]
    en_checks = [
        ("EN Title", "Cheese Cat Bakery", 30),
        ("EN Subtitle", "Cozy 3D Petting & Cat Tycoon", 30),
        ("EN Short Desc", "Run a cozy 2.5D cat bakery & pet your adorable kitten in 3D. Calm idle tycoon!", 80),
        ("EN Promo Text", "Decorate a calm 2.5D cat bakery, pet your cat in 3D, play the optional 1-min Oven Rush, and visit friends' shops—with optional rewarded ads only.", 170),
        ("EN Keywords", "cat,bakery,tycoon,cozy,kitten,petting,3d,idle,healing,cute,simulation,baking,cats,decor,minigame", 100),
    ]
    for label, text, limit in ko_checks + en_checks:
        assert len(text) <= limit, f"{label} exceeds limit ({len(text)} > {limit})"
        assert text in meta_txt, f"{label} draft text out of sync with store-metadata-privacy.md"
    assert "1분(60초) 오븐 러시" in meta_txt and "1-Minute (60s) Oven Rush" in meta_txt
    ok("스토어 메타데이터 초안(KO/EN · 1분 오븐 러시 반영) 글자 수 제한 검증 (10/10 통과)")


def check_oven_rush_1min_correction() -> None:
    """오븐 러시 3분(180초) 오표기가 활성 문서·코드·상수에 남아 있지 않은지 검증한다.
    (단, 행동력 자연 회복 '3분에 1' = ENERGY_REGEN_SEC=180 및 구 3분→1분 정정 이력 대조 문서는 허용)"""
    forbidden_patterns = [
        re.compile(r"선택형\s*3분"),
        re.compile(r"3분\s*오븐\s*러시"),
        re.compile(r"3분\s*주문\s*미니게임"),
        re.compile(r"3분\s*스테이지"),
        re.compile(r"3-[Mm]in\s+Oven\s+Rush"),
        re.compile(r"3分オーブンラッシュ"),
        re.compile(r"RUSH_DURATION_SEC\s*[:=]\s*180\b"),
        re.compile(r"RUSH_SEC\s*[:=]\s*180\b"),
    ]
    exempt_rel = {
        "docs/scripts/verify-mobile-setup.py",
        "docs/pr14-integration-prep/README.md",
        "docs/pr14-integration-prep/reconciliation.json",
        "docs/pr14-integration-prep/verify.mjs",
    }
    scan_roots = [DOCS_DIR, REPO_ROOT / "www", REPO_ROOT / "tools", REPO_ROOT / "firebase"]
    for root in scan_roots:
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(REPO_ROOT).as_posix()
            if rel in exempt_rel or rel.startswith("www/vendor/") or "node_modules" in rel:
                continue
            if path.suffix.lower() not in (".md", ".js", ".mjs", ".json", ".py", ".html", ".css"):
                continue
            txt = path.read_text(encoding="utf-8")
            for pat in forbidden_patterns:
                m = pat.search(txt)
                assert m is None, f"Forbidden 3-minute Oven Rush reference '{m.group(0)}' in {rel} (must be 1분 / 60초)"
    ok("오븐 러시 1분(60초) 정정 가드 검증 (활성 문서·코드·상수 내 3분 러시 표기 0건)")


# ── 2. 실제 앱 코드 대상 검증 (capacitor.config.json / www / android / ios 존재 시) ──

def check_app_codebase(target_root: Path, expected_id: str, audit_only: bool, errors: list[str]) -> None:
    cap_json_path = target_root / "capacitor.config.json"
    www_dir = target_root / "www"
    if not cap_json_path.exists() and not www_dir.exists():
        info(f"앱 본체 코드 미존재({target_root}) — docs/ 전용 검증 모드")
        return

    print(f"\n--- App Codebase Audit ({target_root}) ---")
    report = warn if audit_only else (lambda m: fail(m, errors))

    # 2.1 앱 식별자 전수 일치 검사 (코드 기준 == 문서 기준)
    if expected_id != DOC_BUNDLE_ID:
        report(f"capacitor.config.json appId '{expected_id}' != docs DOC_BUNDLE_ID '{DOC_BUNDLE_ID}'")

    found_ids: dict[str, list[str]] = {}
    if cap_json_path.exists():
        cap = json.loads(cap_json_path.read_text(encoding="utf-8"))
        found_ids["capacitor.config.json (appId)"] = [cap.get("appId", "")]
        if cap.get("ios", {}).get("contentInset") != "never":
            report("capacitor.config.json: ios.contentInset != 'never'")

    gradle_path = target_root / "android/app/build.gradle"
    if gradle_path.exists():
        gtxt = gradle_path.read_text(encoding="utf-8")
        ns = re.findall(r'namespace\s*=\s*"([^"]+)"', gtxt)
        app_ids = re.findall(r'applicationId\s+.*?"([^"]+)"', gtxt)
        found_ids["android/app/build.gradle (namespace)"] = ns
        found_ids["android/app/build.gradle (applicationId fallback)"] = app_ids

    strings_path = target_root / "android/app/src/main/res/values/strings.xml"
    if strings_path.exists():
        stree = ET.parse(strings_path)
        pkgs = [
            el.text or ""
            for el in stree.findall("string")
            if el.attrib.get("name") in ("package_name", "custom_url_scheme")
        ]
        found_ids["android/.../strings.xml (package_name/custom_url_scheme)"] = pkgs

    expected_java_path = target_root / "android/app/src/main/java" / expected_id.replace(".", "/") / "MainActivity.java"
    if (target_root / "android/app/src/main/java").exists():
        if not expected_java_path.exists():
            report(f"Expected Android MainActivity path missing: {expected_java_path.relative_to(target_root)}")
        for java_file in (target_root / "android/app/src/main/java").rglob("MainActivity.java"):
            m = re.search(r"^\s*package\s+([a-zA-Z0-9_.]+)\s*;", java_file.read_text(encoding="utf-8"), re.MULTILINE)
            if m:
                found_ids[str(java_file.relative_to(target_root))] = [m.group(1)]

    pbx_path = target_root / "ios/App/App.xcodeproj/project.pbxproj"
    if pbx_path.exists():
        pbx_ids = sorted(set(re.findall(r"PRODUCT_BUNDLE_IDENTIFIER\s*=\s*([^;]+);", pbx_path.read_text(encoding="utf-8"))))
        found_ids["ios/.../project.pbxproj (PRODUCT_BUNDLE_IDENTIFIER)"] = pbx_ids

    mismatches = []
    for loc, vals in found_ids.items():
        for v in vals:
            if v and v != DOC_BUNDLE_ID:
                mismatches.append(f"{loc}: '{v}' != '{DOC_BUNDLE_ID}'")
    if mismatches:
        report(f"앱 식별자 불일치 {len(mismatches)}건 감지: " + "; ".join(mismatches))
    else:
        ok(f"코드·네이티브·문서 앱 식별자 전체 일치 ({DOC_BUNDLE_ID})")

    # 2.2 가로형 고정 검사 (Android / iOS)
    manifest_path = target_root / "android/app/src/main/AndroidManifest.xml"
    if manifest_path.exists():
        mtree = ET.parse(manifest_path)
        act = mtree.find("./application/activity")
        orient = act.attrib.get(f"{ANDROID_NS}screenOrientation") if act is not None else None
        if orient == "sensorLandscape":
            ok("AndroidManifest.xml 가로형 고정 (screenOrientation=sensorLandscape)")
        else:
            report(f"AndroidManifest.xml screenOrientation='{orient}' (expected sensorLandscape)")

    ios_info_path = target_root / "ios/App/App/Info.plist"
    if ios_info_path.exists():
        with ios_info_path.open("rb") as f:
            iinfo = plistlib.load(f)
        orients = iinfo.get("UISupportedInterfaceOrientations", [])
        expected_orient = ["UIInterfaceOrientationLandscapeLeft", "UIInterfaceOrientationLandscapeRight"]
        if orients == expected_orient and iinfo.get("UIRequiresFullScreen") is True:
            ok("ios/App/App/Info.plist 가로형 전용 + UIRequiresFullScreen=true 확인")
        else:
            report(f"ios Info.plist orientation/fullscreen 불일치: {orients}, fullScreen={iinfo.get('UIRequiresFullScreen')}")

    if not (target_root / "ios/App/App/PrivacyInfo.xcprivacy").exists():
        warn("ios/App/App/PrivacyInfo.xcprivacy 미존재 (App Store 정식 제출 전 docs/templates/PrivacyInfo.xcprivacy 적용 필요)")
    else:
        ok("ios/App/App/PrivacyInfo.xcprivacy 존재")

    # 2.3 세이프 에어리어(viewport-fit, 노치/다이나믹아일랜드) 검사
    idx_path = www_dir / "index.html"
    css_path = www_dir / "css/style.css"
    native_js = www_dir / "js/platform/native.js"
    if idx_path.exists() and css_path.exists():
        idx_txt = idx_path.read_text(encoding="utf-8")
        css_txt = css_path.read_text(encoding="utf-8")
        has_vp = "viewport-fit=cover" in idx_txt
        has_insets = all(k in css_txt for k in ("safe-area-inset-left", "safe-area-inset-right", "safe-area-inset-top", "safe-area-inset-bottom"))
        has_hud_inset = bool(re.search(r"#hud\s*\{[^}]*inset:\s*var\(--st", css_txt))
        has_native_insets = native_js.exists() and "safeInsets" in native_js.read_text(encoding="utf-8")
        if has_vp and has_insets and has_hud_inset and has_native_insets:
            ok("세이프 에어리어 검증 통과 (viewport-fit=cover · 4방향 safe-area-inset · #hud inset · safeInsets())")
        else:
            report(f"세이프 에어리어 누락: vp={has_vp}, insets={has_insets}, hud={has_hud_inset}, native={has_native_insets}")

    # 2.4 풀스크린 양옆 잘림 방지 검사 (16:9 중앙 + 좌우 확장 배경 + 세이프 하단)
    main_js = www_dir / "js/main.js"
    layout_js = www_dir / "js/game/layout.js"
    render_js = www_dir / "js/game/render.js"
    if main_js.exists() and layout_js.exists() and render_js.exists():
        mtxt = main_js.read_text(encoding="utf-8")
        ltxt = layout_js.read_text(encoding="utf-8")
        rtxt = render_js.read_text(encoding="utf-8")
        viewport = www_dir / "js/platform/viewport.js"
        if viewport.exists():
            # 제목과 게임 양쪽에서 공유하는 가로 무대. 화면 회전 시 입력과 노치도 회전해야 한다.
            view = viewport.read_text(encoding="utf-8")
            boot = www_dir / "js/boot.js"
            has_fit = (
                boot.is_file() and "fitStage(stage)" in boot.read_text(encoding="utf-8")
                and "fitStage(stage)" in mtxt and "clientPoint(" in mtxt
                and all(part in view for part in (
                    "innerHeight > innerWidth", "clockwise ? innerHeight : innerWidth",
                    "clockwise ? innerWidth : innerHeight", "Math.min(w / W, h / H)",
                    "VIEW.ox = (VIEW.w - W) / 2", "VIEW.oy = (VIEW.h - H) / 2",
                    "'--sl'", "'--sr'", "'--st'", "'--sb'", "44 / scale",
                    "rotate(90deg)", "x: v, y: 1 - u",
                ))
            )
            # 바닥선 위·아래를 각각 채우고 16:9 바깥쪽까지 같은 실내 원화를 연장한다.
            has_side_fill = (
                (www_dir / "assets/img/interface/bakery.webp").is_file()
                and all(part in rtxt for part in (
                    "drawArtBackground(x, img.shop_bg)", "Math.max(VIEW.w / im.width",
                    "FLOOR_Y + VIEW.oy", "H + VIEW.oy - FLOOR_Y", "dx = (W - w) / 2",
                    "x.drawImage(im, dx, dy, w, h)", "x.drawImage(bg, -VIEW.ox, -VIEW.oy, VIEW.w, VIEW.h)",
                ))
            )
        else:
            # --repo-dir로 이전 버전을 점검할 때의 원래 조건
            has_fit = "Math.min(innerWidth / W, innerHeight / H)" in mtxt and "VIEW.ox" in mtxt and "'--sl'" in mtxt and "'--sr'" in mtxt
            has_side_fill = "VIEW.ox" in rtxt and "drawSideDecor" in rtxt
        has_safe_bottom = "safeBottom" in ltxt and "catFloorMax" in ltxt
        if has_fit and has_safe_bottom and has_side_fill:
            ok("풀스크린 양옆 잘림 방지 검증 통과 (16:9 중앙 fit · 좌우 배경 확장 · 하단 세이프 바운드)")
        else:
            report(f"풀스크린/양옆 잘림 방어 미흡: fit={has_fit}, safeBottom={has_safe_bottom}, sideFill={has_side_fill}")

    # 2.5 아이콘/스플래시 규격 및 파스텔 정책 검사 (Pillow 사용 가능 시)
    assets_dir = target_root / "assets"
    if assets_dir.exists():
        try:
            from PIL import Image
            checks = [
                ("icon-only.png", (1024, 1024), "RGB"),
                ("icon-background.png", (1024, 1024), "RGB"),
                ("icon-foreground.png", (1024, 1024), "RGBA"),
                ("splash.png", (2732, 2732), "RGB"),
            ]
            all_asset_ok = True
            for fname, exp_size, exp_mode in checks:
                p = assets_dir / fname
                if not p.exists():
                    report(f"assets/{fname} 누락")
                    all_asset_ok = False
                    continue
                im = Image.open(p)
                if im.size != exp_size or im.mode != exp_mode:
                    report(f"assets/{fname} 규격 불일치: got {im.size} {im.mode}, expected {exp_size} {exp_mode}")
                    all_asset_ok = False
                if fname == "icon-foreground.png":
                    bbox = im.getbbox()
                    if bbox:
                        span = max(bbox[2] - bbox[0], bbox[3] - bbox[1])
                        if span > 683:
                            warn(f"assets/icon-foreground.png 전경 폭 {span}px > Adaptive 안전원(626~683px) — 원형 런처에서 외곽 미세 잘림 가능")
            if all_asset_ok:
                ok("assets/ 아이콘(1024 RGB/RGBA)·스플래시(2732 RGB) 규격 검증 통과")
        except ImportError:
            info("Pillow 미설치로 assets/*.png 픽셀 검사 생략")

    # 2.6 가격 표기 · 서버 이상감지 · 계정 삭제 사전 점검 (경고 리포트)
    prod_js = www_dir / "js/data/products.js"
    meta_ui = www_dir / "js/ui/meta_ui.js"
    if prod_js.exists() and meta_ui.exists():
        ptxt = prod_js.read_text(encoding="utf-8")
        utxt = meta_ui.read_text(encoding="utf-8")
        m_pass = re.search(r"id:\s*'nyanPass'.*?priceLabel:\s*'([^']+)'", ptxt, re.S)
        m_ui = re.search(r"냥패스 열기\s*(₩[0-9,]+)", utxt)
        if m_pass and m_ui and m_pass.group(1) != m_ui.group(1):
            warn(f"이슈 #4 가격 표기 불일치: products.js nyanPass='{m_pass.group(1)}' vs meta_ui.js='{m_ui.group(1)}'")

    online_js = www_dir / "js/game/online.js"
    if online_js.exists():
        otxt = online_js.read_text(encoding="utf-8")
        if "paid: Object.keys(S.iap).filter((k) => S.iap[k]).length" in otxt:
            warn("이슈 #4/#6 점검: online.js summary().paid가 소모성 젤리(gems_s/m/l) 구매를 미집계 → detect.js gems_free 오탐 주의")

    cloud_js = www_dir / "js/platform/cloud.js"
    rules_path = target_root / "firebase/firestore.rules"
    if cloud_js.exists() and rules_path.exists():
        if "deleteAccount" not in cloud_js.read_text(encoding="utf-8") or "allow delete" not in rules_path.read_text(encoding="utf-8"):
            warn("이슈 #6 점검: 인앱 계정 삭제(deleteAccount / firestore.rules allow delete) 미구현 — Apple 5.1.1(v) · Play 정책 대비 필요")

    # 2.7 반려된 Tripo GLB 미등록 확인
    props_json = www_dir / "assets/models/props.json"
    if props_json.exists():
        pdata = json.loads(props_json.read_text(encoding="utf-8"))
        pet_cat_file = (pdata.get("props", {}).get("pet_cat") or {}).get("file", "")
        if "tripo" in str(pet_cat_file).lower():
            report(f"반려된 Tripo 고양이 GLB가 props.json에 등록되어 있음: {pet_cat_file}")
        else:
            ok("반려된 Tripo 고양이 GLB 미등록 확인 (교감 2.5D 퍼펫 기본, 리깅 GLB 대기)")


def report_environment_readiness() -> None:
    android_home = os.environ.get("ANDROID_HOME", "")
    has_api36 = bool(android_home) and (Path(android_home) / "platforms" / "android-36").exists()
    has_api37 = bool(android_home) and (Path(android_home) / "platforms" / "android-37").exists()
    has_xcode = shutil.which("xcodebuild") is not None
    node_ver = subprocess.run(["node", "-v"], capture_output=True, text=True).stdout.strip()
    info(
        f"환경 상태: node={node_ver}, ANDROID_HOME={android_home or 'unset'} "
        f"(api36={'YES' if has_api36 else 'NO'}, api37={'YES' if has_api37 else 'NO'}), "
        f"xcodebuild={'YES' if has_xcode else 'NO (Linux VM)'}"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Cheese Cat Bakery mobile docs & app setup")
    parser.add_argument("--repo-dir", type=Path, default=SCRIPT_REPO_ROOT, help="App repository root to audit")
    parser.add_argument("--audit-only", action="store_true", help="Report app-code mismatches as warnings instead of failing exit code")
    args = parser.parse_args()

    target_root = args.repo_dir.resolve()
    expected_id = resolve_expected_bundle_id(target_root)
    errors: list[str] = []

    print("=== Cheese Cat Bakery Mobile Setup Verification ===")
    check_capacitor_config_template(expected_id, errors)
    check_android_manifest_template(expected_id, errors)
    check_ios_plist_templates(expected_id, errors)
    check_keystore_properties()
    check_cross_doc_consistency(expected_id, errors)
    check_metadata_limits()
    check_app_codebase(target_root, expected_id, args.audit_only, errors)
    check_oven_rush_1min_correction()
    report_environment_readiness()

    if errors:
        print(f"=== VERIFICATION FAILED ({len(errors)} error(s)) ===")
        return 1
    print("=== ALL AUTOMATED CHECKS PASSED ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())
