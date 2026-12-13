#!/usr/bin/env python3
"""
치즈냥 베이커리 (com.studioashbell.cheesecatbakery)
Capacitor / Android / iOS 래핑 설정 템플릿 및 문서 자동 검증 스크립트.

메인 게임 코드나 외부 스토어에는 일절 접근하지 않고,
docs/ 내 설정 파일 구문, 번들 ID 일관성, 가로형 고정, Safe Area,
스타일 정정(아이콘만 파스텔), 내부 링크 정합성을 검증합니다.
"""

from __future__ import annotations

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
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"

REPO_ROOT = Path(__file__).resolve().parents[2]
DOCS_DIR = REPO_ROOT / "docs"
TEMPLATES_DIR = DOCS_DIR / "templates"

# 코드가 기준이다: 실제 capacitor.config.json 의 appId 를 읽어 문서 · 네이티브 프로젝트와 비교한다 (이슈 #3)
_CODE_CFG = REPO_ROOT / "capacitor.config.json"
EXPECTED_BUNDLE_ID = json.loads(_CODE_CFG.read_text(encoding="utf-8"))["appId"] if _CODE_CFG.exists() else DOC_BUNDLE_ID


def check_code_identifiers():
    """코드 쪽 식별자(Capacitor · Android · iOS)가 문서의 확정 값과 모두 같은지 확인."""
    assert EXPECTED_BUNDLE_ID == DOC_BUNDLE_ID, f"capacitor.config.json appId {EXPECTED_BUNDLE_ID} != docs {DOC_BUNDLE_ID}"
    gradle = REPO_ROOT / "android/app/build.gradle"
    if gradle.exists():
        g = gradle.read_text(encoding="utf-8")
        assert f'namespace = "{EXPECTED_BUNDLE_ID}"' in g and f'"{EXPECTED_BUNDLE_ID}"' in g.split("applicationId", 1)[1].splitlines()[0], "android applicationId/namespace mismatch"
        assert (REPO_ROOT / "android/app/src/main/java" / EXPECTED_BUNDLE_ID.replace(".", "/") / "MainActivity.java").exists(), "android package path mismatch"
    pbx = REPO_ROOT / "ios/App/App.xcodeproj/project.pbxproj"
    if pbx.exists():
        ids = set(re.findall(r"PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);", pbx.read_text(encoding="utf-8")))
        assert ids == {EXPECTED_BUNDLE_ID}, f"iOS PRODUCT_BUNDLE_IDENTIFIER mismatch: {ids}"


class VerificationFailure(AssertionError):
    pass


def ok(msg: str) -> None:
    print(f"[PASS] {msg}")


def warn(msg: str) -> None:
    print(f"[INFO] {msg}")


def check_capacitor_config_ts() -> None:
    src = TEMPLATES_DIR / "capacitor.config.ts.example"
    assert src.exists(), f"Missing {src}"
    text = src.read_text(encoding="utf-8")

    # Strip `import type` and `: CapacitorConfig` so Node can execute standalone without node_modules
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

    assert cfg["appId"] == EXPECTED_BUNDLE_ID, f"Unexpected appId: {cfg['appId']}"
    assert cfg["appName"] == "치즈냥 베이커리"
    assert cfg["webDir"] == "dist"
    assert cfg["server"]["androidScheme"] == "https"
    assert cfg["android"]["webContentsDebuggingEnabled"] is False
    assert cfg["ios"]["contentInset"] == "never"
    assert cfg["ios"]["scrollEnabled"] is False
    assert cfg["ios"]["allowsLinkPreview"] is False
    assert cfg["plugins"]["SplashScreen"]["launchAutoHide"] is False
    assert cfg["plugins"]["SplashScreen"]["splashFullScreen"] is True
    assert cfg["plugins"]["StatusBar"]["overlaysWebView"] is True
    providers = cfg["plugins"]["FirebaseAuthentication"]["providers"]
    assert "google.com" in providers and "apple.com" in providers
    ok("capacitor.config.ts.example 구문 실행 및 스키마 검증 (Node 22, prod 기본값)")


def check_android_manifest() -> None:
    path = TEMPLATES_DIR / "AndroidManifest.snippet.xml"
    tree = ET.parse(path)
    root = tree.getroot()
    assert root.attrib.get("package") == EXPECTED_BUNDLE_ID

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
    assert app is not None
    assert app.attrib.get(f"{ANDROID_NS}hardwareAccelerated") == "true"

    act = app.find("activity")
    assert act is not None
    orient = act.attrib.get(f"{ANDROID_NS}screenOrientation")
    assert orient == "sensorLandscape", f"Expected sensorLandscape, got {orient}"
    assert act.attrib.get(f"{ANDROID_NS}hardwareAccelerated") == "true"
    ok("AndroidManifest.snippet.xml XML 유효성 · 패키지 ID · sensorLandscape · 최소 권한 검증")


def check_ios_plists() -> None:
    # 1. Info.plist.snippet.xml
    info_path = TEMPLATES_DIR / "Info.plist.snippet.xml"
    with info_path.open("rb") as f:
        info = plistlib.load(f)
    assert info["CFBundleIdentifier"] == EXPECTED_BUNDLE_ID
    assert info["ITSAppUsesNonExemptEncryption"] is False
    assert info["UIRequiresFullScreen"] is True
    expected_orient = [
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
    ]
    assert info["UISupportedInterfaceOrientations"] == expected_orient
    assert info["UISupportedInterfaceOrientations~ipad"] == expected_orient
    assert info.get("NSUserTrackingUsageDescription", "").strip() != ""
    assert info.get("GADApplicationIdentifier", "").startswith("ca-app-pub-")
    assert len(info.get("SKAdNetworkItems", [])) >= 1
    ok("Info.plist.snippet.xml plist 유효성 · 번들 ID · 가로형 전용 · ATT/AdMob 검증")

    # 2. PrivacyInfo.xcprivacy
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

    # 3. ExportOptions.plist
    exp_path = TEMPLATES_DIR / "ExportOptions.plist"
    with exp_path.open("rb") as f:
        exp = plistlib.load(f)
    assert exp["method"] == "app-store-connect"
    assert exp["destination"] == "export", "Default ExportOptions destination must be safe 'export' (no auto-upload)"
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


def check_cross_doc_consistency() -> None:
    md_files = sorted(DOCS_DIR.glob("*.md"))
    assert len(md_files) >= 5, "Expected at least 5 markdown docs in docs/"

    for path in list(DOCS_DIR.rglob("*")):
        if not path.is_file() or path.name == Path(__file__).name or path.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        txt = path.read_text(encoding="utf-8")
        for old_id in FORBIDDEN_OLD_IDS:
            assert old_id not in txt, f"Forbidden old ID '{old_id}' in {path}"
        assert 'screenOrientation="portrait"' not in txt, f"Leftover portrait orientation in {path}"
        assert "<string>UIInterfaceOrientationPortrait</string>" not in txt, f"Leftover iOS portrait orientation in {path}"

    for md in md_files:
        txt = md.read_text(encoding="utf-8")
        if md.name in ("3D_PROPS.md", "DESIGN.md", "FIREBASE.md"):  # 게임 설계 문서는 패키징 문서가 아니다
            continue
        assert EXPECTED_BUNDLE_ID in txt, f"Expected bundle ID missing in {md}"
        for m in re.finditer(r"\]\((\./[^)#]+)\)", txt):
            target = (md.parent / m.group(1)).resolve()
            assert target.exists(), f"Broken relative link '{m.group(1)}' in {md}"

    # Verify Safe Area landscape guidance
    cap_txt = (DOCS_DIR / "capacitor-setup.md").read_text(encoding="utf-8")
    assert "viewport-fit=cover" in cap_txt
    assert "safe-area-inset-left" in cap_txt

    # Verify 2026-12-13 style correction (pastel icon ONLY, not whole game)
    icon_txt = (DOCS_DIR / "icon-splash-spec.md").read_text(encoding="utf-8")
    assert "전체를 파스텔톤으로 고정하지 않습니다" in icon_txt
    assert "아이콘만 파스텔톤" in icon_txt
    assert "1920 × 1080" in icon_txt and "2868 × 1320" in icon_txt

    ok("전 문서 번들 ID 일관성 · 가로형 고정 · Safe Area · 스타일 정정(아이콘만 파스텔) · 상대 링크 검증")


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


def report_environment_readiness() -> None:
    android_home = os.environ.get("ANDROID_HOME", "")
    has_api36 = bool(android_home) and (Path(android_home) / "platforms" / "android-36").exists()
    has_pkg = (REPO_ROOT / "package.json").exists()
    has_dist = (REPO_ROOT / "dist").exists()
    has_xcode = shutil.which("xcodebuild") is not None

    warn(f"로컬 환경: ANDROID_HOME={android_home or 'unset'} (android-36={'YES' if has_api36 else 'NO'}), xcodebuild={'YES' if has_xcode else 'NO (Linux VM)'}")
    warn(f"메인 게임 통합 상태(main): package.json={'YES' if has_pkg else 'NO (Claude 작업 브랜치 대기)'}, dist/={'YES' if has_dist else 'NO'}")


def main() -> int:
    print("=== Cheese Cat Bakery Mobile Setup Verification ===")
    check_capacitor_config_ts()
    check_android_manifest()
    check_ios_plists()
    check_keystore_properties()
    check_cross_doc_consistency()
    check_code_identifiers()
    check_metadata_limits()
    check_oven_rush_1min_correction()
    report_environment_readiness()
    print("=== ALL AUTOMATED CHECKS PASSED ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())
