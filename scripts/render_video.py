"""Render the fly-through video (video/flythrough.mp4, 720×1280, 20 fps) from index.html.

Needs: pip install playwright && playwright install chromium, plus ffmpeg on PATH.
The page exposes window.__tour(f) which draws one deterministic frame for f in [0, 1];
opening index.html?video hides the panels.

Usage:  python3 scripts/render_video.py [--frames 600] [--width 720] [--height 1280]
"""

import argparse
import asyncio
import os
import shutil
import subprocess
import tempfile

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


async def render(frames, w, h, outdir):
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        )
        page = await browser.new_page(viewport={"width": w, "height": h})
        await page.goto("file://" + os.path.abspath(os.path.join(ROOT, "index.html")) + "?video", timeout=90000)
        await page.wait_for_function("window.__ready", timeout=60000)
        for i in range(frames):
            await page.evaluate(f"window.__tour({i / (frames - 1)})")
            await page.screenshot(path=os.path.join(outdir, f"f{i:05d}.jpg"), type="jpeg", quality=88)
        await browser.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", type=int, default=600)
    ap.add_argument("--width", type=int, default=720)
    ap.add_argument("--height", type=int, default=1280)
    a = ap.parse_args()
    tmp = tempfile.mkdtemp()
    try:
        asyncio.run(render(a.frames, a.width, a.height, tmp))
        os.makedirs(os.path.join(ROOT, "video"), exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-framerate",
                "20",
                "-i",
                os.path.join(tmp, "f%05d.jpg"),
                "-vf",
                "tpad=stop_mode=clone:stop_duration=2,format=yuv420p",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "23",
                "-movflags",
                "+faststart",
                os.path.join(ROOT, "video", "flythrough.mp4"),
            ],
            check=True,
        )
        print("video/flythrough.mp4 written")
    finally:
        shutil.rmtree(tmp)


if __name__ == "__main__":
    main()
