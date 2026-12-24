"""Quality gates — one command runs every check and writes reports/QUALITY.md.

Project settings live in quality.config.json at the project root (see the quality-gates skill's
templates/quality.config.json). This file is the same for every project.

    python scripts/quality/run.py               # fast gates (about 1 minute)
    python scripts/quality/run.py --mutation    # + mutation testing (slow, ~10–20 minutes)
    python scripts/quality/run.py --smoke       # + browser smoke test (needs playwright)

Gates (numbers are the standard; change them in GATES below):

    unit tests      every test passes
    coverage        core/ + model/ line coverage ≥ 90 %
    CRAP            every function in core/ + model/ scores ≤ 10      (Uncle Bob's crapper)
    duplication     no pair of functions ≥ 0.8 similar, all of src/js  (Uncle Bob's dryer)
    layers          imports follow core ← model ← scene/services ← ui
    mutation        no surviving mutant in core/ + model/              (Uncle Bob's mutator)
                    except ones listed with a reason in scripts/quality/mutants_allowed.txt
    smoke           every browser check in scripts/smoke_test.py passes

Uncle Bob's tools (github.com/unclebob/crapper, dryer, mutator) are cloned at pinned commits into
.tools/ the first time, with their own Python virtual environment. Nothing is installed globally.
Exit code: 0 when every gate that ran passed, 1 otherwise.
"""

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / ".tools"
REPORT = ROOT / "reports" / "QUALITY.md"
CFG = json.loads((ROOT / "quality.config.json").read_text(encoding="utf-8"))
PURE = CFG["unit_tested_paths"]  # the layers covered by unit tests (CRAP + mutation run here)
GATES = {"coverage": 90.0, "crap": 10.0, "dry": 0.8, **CFG.get("thresholds", {})}

# Pinned versions of Uncle Bob's tools (update deliberately, then re-run the gates).
BOB = {
    "crapper": "fdd0c01387e4211c74b23c2cdd11c06d90883838",
    "dryer": "ad371d460854b937039410d2c3889a4da94a753a",
    "mutator": "264dc965fa79b60942018143e7e323b517635a69",
}
# tree-sitter-language-pack 2.x removed the download() API the tools use
TOOL_DEPS = ["tree-sitter>=0.24", "tree-sitter-language-pack>=0.7,<2"]

WIN = os.name == "nt"


# ---------------------------------------------------------------------------------------- helpers


def run(cmd, **kw):
    """Run a command from the project root and return (exit code, combined output)."""
    p = subprocess.run(cmd, cwd=kw.pop("cwd", ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace", **kw)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def step(title):
    print(f"\n=== {title} ===", flush=True)


def venv_python():
    return TOOLS / "venv" / ("Scripts/python.exe" if WIN else "bin/python")


def ensure_tools():
    """Clone Uncle Bob's tools at the pinned commits and install them into .tools/venv."""
    TOOLS.mkdir(exist_ok=True)
    fresh = not venv_python().exists()
    for name, sha in BOB.items():
        d = TOOLS / name
        if not d.exists():
            run(["git", "clone", "-q", f"https://github.com/unclebob/{name}.git", str(d)])
        code, head = run(["git", "rev-parse", "HEAD"], cwd=d)
        if head.strip() != sha:
            run(["git", "fetch", "-q", "origin", sha], cwd=d)
            run(["git", "checkout", "-q", sha], cwd=d)
    if fresh:
        run([sys.executable, "-m", "venv", str(TOOLS / "venv")])
        pip = [str(venv_python()), "-m", "pip", "install", "-q"]
        code, out = run(pip + TOOL_DEPS + [f"-e{TOOLS / n}" for n in BOB])
        if code:
            sys.exit("Could not install Uncle Bob's tools:\n" + out)


def bob(tool, *args, cwd=ROOT):
    return run([str(venv_python()), "-m", tool, *args], cwd=cwd)


# ------------------------------------------------------------------------------------------ gates


def gate_unit():
    step("Unit tests + coverage (vitest)")
    shutil.rmtree(ROOT / "coverage", ignore_errors=True)
    code, out = run(CFG["unit_test_with_coverage"], shell=True)
    passed, failed = count_tests(out)
    summary = ROOT / CFG.get("coverage_summary", "coverage/coverage-summary.json")
    cov = json.loads(summary.read_text())["total"] if summary.exists() else None
    print(out[-1500:])
    return [
        {
            "name": "單元測試",
            "standard": "全部通過",
            "result": f"{passed} 通過" + (f"、{failed} 失敗" if failed else ""),
            "ok": code == 0 and failed == 0 and passed > 0,
        },
        {
            "name": "覆蓋率（" + "、".join(PURE) + "）",
            "standard": f"行 ≥ {GATES['coverage']:.0f}%",
            "result": f"行 {cov['lines']['pct']:.1f}%・分支 {cov['branches']['pct']:.1f}%" if cov else "沒有報告",
            "ok": bool(cov) and cov["lines"]["pct"] >= GATES["coverage"],
        },
    ]


def count_tests(out):
    """Passed/failed counts from vitest, jest, pytest or go test output."""
    for pat in (r"Tests\s+(?:(\d+) failed \| )?(\d+) passed", r"Tests:\s+(?:(\d+) failed, )?(\d+) passed", r"(?:(\d+) failed, )?(\d+) passed"):
        m = re.search(pat, out)
        if m:
            return int(m.group(2)), int(m.group(1) or 0)
    return 0, None


CRAP_ROW = re.compile(r"^(\S+)\s+(\S+)\s+(\d+)\s+([\d.]+%|N/A)\s+([\d.]+)\s*$")


def gate_crap():
    step("CRAP (Uncle Bob's crapper)")
    code, out = bob("crapper", "--use-existing-coverage", *PURE)
    rows = [m.groups() for m in map(CRAP_ROW.match, out.splitlines()) if m]
    rows = [(f, ns, int(cc), cov, float(crap)) for f, ns, cc, cov, crap in rows]
    rows.sort(key=lambda r: -r[4])
    bad = [r for r in rows if r[4] > GATES["crap"]]
    print("\n".join(out.splitlines()[:16]))
    worst = rows[0] if rows else None
    detail = "| 函式 | 檔案 | 複雜度 | 覆蓋率 | CRAP |\n|---|---|---|---|---|\n" + "\n".join(
        f"| `{f}` | {ns.replace('js.', '')} | {cc} | {cov} | {'**' if c > GATES['crap'] else ''}{c}{'**' if c > GATES['crap'] else ''} |"
        for f, ns, cc, cov, c in rows[:10]
    )
    return [
        {
            "name": "CRAP（複雜度×沒測到）",
            "standard": f"每個函式 ≤ {GATES['crap']:.0f}",
            "result": (f"{len(rows)} 個函式，最高 {worst[4]}（`{worst[0]}`）" if worst else "沒有結果") + (f"，{len(bad)} 個超標" if bad else ""),
            "ok": bool(rows) and not bad,
            "detail": ("CRAP 最高的 10 個函式", detail),
        }
    ]


def gate_dry():
    step("Duplication (Uncle Bob's dryer)")
    # dryer reads TypeScript but not plain .js; JavaScript is valid TypeScript syntax, so copy as .ts
    tmp = ROOT / ".metrics" / "dry-src"
    shutil.rmtree(tmp, ignore_errors=True)
    for root in CFG["dry_paths"]:
        for f in (ROOT / root).rglob("*"):
            if f.is_file() and f.suffix in CFG.get("source_suffixes", [".js", ".ts", ".py", ".java", ".go", ".clj"]):
                dst = tmp / root / f.relative_to(ROOT / root)
                if f.suffix in (".js", ".mjs", ".jsx"):
                    dst = dst.with_suffix(".ts")
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(f, dst)
    code, out = bob("dryer", "--threshold", str(GATES["dry"]), ".", cwd=tmp)
    print(out[-1500:])
    none = "No duplicate candidates" in out
    pairs = len(re.findall(r"^\s*[\d.]+\s", out, re.M)) if not none else 0
    return [
        {
            "name": "重複程式碼",
            "standard": f"相似度 < {GATES['dry']}",
            "result": "沒有重複" if none else f"{pairs or '有'} 組相似程式碼（見下方）",
            "ok": none,
            "detail": None if none else ("重複程式碼", "```\n" + out.replace(str(tmp), "src/js").strip()[-3000:] + "\n```"),
        }
    ]


def gate_layers():
    step("Layer rules")
    if not CFG.get("layers_command"):
        return []
    code, out = run(CFG["layers_command"], shell=True)
    print(out)
    return [
        {
            "name": "依賴方向",
            "standard": CFG.get("layers_rule", "見 scripts/quality/check_layers.mjs"),
            "result": "全部符合" if code == 0 else out.splitlines()[0],
            "ok": code == 0,
            "detail": None if code == 0 else ("依賴方向違規", "```\n" + out + "\n```"),
        }
    ]


def allowed_mutants():
    """Lines 'src/js/x.js:12 a -> b  # reason' — equivalent mutants that cannot be killed."""
    f = ROOT / "scripts" / "quality" / "mutants_allowed.txt"
    if not f.exists():
        return {}
    out = {}
    for line in f.read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            key, _, why = line.partition("#")
            out[" ".join(key.split())] = why.strip()
    return out


def gate_mutation():
    step("Mutation testing (Uncle Bob's mutator) — slow")
    code, out = bob(
        "mutator", "--mutate-all", "--use-existing-coverage", "--test-command", CFG["unit_test_quiet"], *CFG.get("mutation_paths", PURE)
    )
    killed = len(re.findall(r"^KILLED\s", out, re.M))
    survivors = [" ".join(l.split()[1:]) for l in out.splitlines() if l.startswith("SURVIVED")]
    allowed = allowed_mutants()
    real = [s for s in survivors if s not in allowed]
    total = killed + len(survivors)
    print(out[-2000:])
    detail = "\n".join(f"- `{s}`" for s in real) or "（沒有）"
    if survivors and len(real) < len(survivors):
        detail += f"\n\n另有 {len(survivors) - len(real)} 個已確認無法殺死的變異體（等價變異），理由見 `scripts/quality/mutants_allowed.txt`。"
    return [
        {
            "name": "變異測試",
            "standard": "沒有存活的變異體",
            "result": f"{total} 個變異：殺死 {killed}、存活 {len(real)}"
            + (f"（另 {len(survivors) - len(real)} 個已註記）" if len(real) < len(survivors) else "")
            + (f"・分數 {killed / total * 100:.0f}%" if total else ""),
            "ok": total > 0 and not real,
            "detail": ("存活的變異體（測試沒抓到的改動）", detail),
        }
    ]


def gate_smoke():
    step("Smoke / end-to-end test")
    if not CFG.get("smoke_command"):
        return []
    code, out = run(CFG["smoke_command"], shell=True)
    passed = len(re.findall(r"^PASS ", out, re.M))
    failed = re.findall(r"^FAIL (.*)", out, re.M)
    print(out[-2000:])
    return [
        {
            "name": "冒煙／端到端測試",
            "standard": "全部通過",
            "result": f"{passed} 通過" + (f"、{len(failed)} 失敗" if failed else ""),
            "ok": code == 0 and passed > 0,
            "detail": None if not failed else ("冒煙測試失敗項目", "\n".join(f"- {f}" for f in failed)),
        }
    ]


# ----------------------------------------------------------------------------------------- report


def commit_label():
    code, sha = run(["git", "rev-parse", "--short", "HEAD"])
    return sha.strip() if code == 0 else "（尚未 commit）"


def write_report(results, skipped):
    now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    ok = all(r["ok"] for r in results)
    lines = [
        "# 品質報告",
        "",
        f"{'✅ 全部通過' if ok else '❌ 有檢查沒通過'}・{now}・commit `{commit_label()}`",
        "",
        "| 檢查 | 標準 | 結果 | |",
        "|---|---|---|---|",
        *[f"| {r['name']} | {r['standard']} | {r['result']} | {'✅' if r['ok'] else '❌'} |" for r in results],
    ]
    if skipped:
        lines += ["", f"這次沒有執行：{'、'.join(skipped)}。"]
    for r in results:
        if r.get("detail"):
            title, body = r["detail"]
            lines += ["", f"## {title}", "", body]
    lines += ["", "怎麼看這份報告：見 `docs/QUALITY_GUIDE.md`。", ""]
    text = "\n".join(lines)
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text(text, encoding="utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):  # shown on the GitHub Actions run page
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(text)
    return ok, text


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--mutation", action="store_true", help="also run mutation testing (slow)")
    ap.add_argument("--smoke", action="store_true", help="also run the browser smoke test")
    a = ap.parse_args()

    ensure_tools()
    results = gate_unit() + gate_crap() + gate_dry() + gate_layers()
    skipped = []
    results += gate_mutation() if a.mutation else (skipped.append("變異測試（加 --mutation）") or [])
    results += gate_smoke() if a.smoke else (skipped.append("瀏覽器冒煙測試（加 --smoke）") or [])

    ok, text = write_report(results, skipped)
    print("\n" + text)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
