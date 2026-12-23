"""Build the single-file app: index.html.

1. esbuild bundles src/js/main.js (+ three.js) into one IIFE script.
2. src/styles/*.css are concatenated in a fixed order.
3. Both, plus data/data.json, are inlined into src/template.html.

Usage:  python3 scripts/build_html.py      (npm run build runs this after build_data.py)
"""

import os
import shutil
import subprocess

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CSS_ORDER = ["base", "map", "controls", "popup", "reminders", "album", "ride", "panel", "responsive"]


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


# On Windows npx is npx.cmd, which subprocess can't find by the bare name.
NPX = shutil.which("npx") or "npx"


def main():
    subprocess.run(
        [
            NPX,
            "esbuild",
            "src/js/main.js",
            "--bundle",
            "--minify",
            "--format=iife",
            "--target=es2020",
            "--outfile=build/app.js",
            "--log-level=warning",
        ],
        cwd=ROOT,
        check=True,
    )
    app = read("build/app.js").replace("</script", "<\\/script")  # never close the script tag early
    css = "\n".join(read(f"src/styles/{n}.css") for n in CSS_ORDER)
    data = read("data/data.json").replace("</", "<\\/")
    html = read("src/template.html")
    html = html.replace("/*__CSS__*/", css, 1).replace("__DATA__", data, 1).replace("__APP__", app, 1)
    with open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    print("index.html", round(len(html.encode()) / 1024), "KB")


if __name__ == "__main__":
    main()
