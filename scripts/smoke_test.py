"""Headless smoke test for index.html (run with: npm run smoke).

Checks that the page boots without JS errors, a POI card opens, and the
"我的連結" flow works end to end: add an https link -> list + pin badge,
reject non-https, survive a reload (localStorage), delete by id.
Then the photo flow (旅程相簿): batch-upload tests/fixtures/*.jpg and check
auto-placement (GPS -> 777 sign, capture time -> 礁溪, nothing -> 未歸位),
duplicate skipping, survival across reload (IndexedDB) and two-step delete.
Then 騎乘紀錄: import tests/fixtures/ride_beiyi.gpx (a synthetic ride along the 北宜 variant),
check the plan comparison and that a time-only photo is re-placed by the real track.
Finally 「我在哪」 with a faked browser position at the 777 sign.

Requires: pip install playwright && playwright install chromium
Optional: set CHROME=/path/to/chrome to use an installed Chrome instead.
"""

import asyncio
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file:///" + os.path.join(ROOT, "index.html").replace("\\", "/").lstrip("/")
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]

# JS snippets run in the page
FIRST_PIN = """(() => {
  const b = [...document.querySelectorAll('#pins button.pin')].find((x) => x.offsetParent);
  b.click();
  return b.getAttribute('aria-label');
})()"""
FIXTURES = os.path.join(ROOT, "tests", "fixtures")
GROUPS = """[...document.querySelectorAll('#albc .ag')]
  .filter((g) => g.querySelector('.th'))
  .map((g) => g.querySelector('b').textContent + ':' + g.querySelectorAll('.th').length)"""
MY_LINKS = "[...document.querySelectorAll('#popc .mine li a')].map((a) => a.href)"


def badge(name):
    return f"""(() => {{
  const b = [...document.querySelectorAll('#pins button.pin')].find((x) => x.getAttribute('aria-label') === {name!r});
  const n = b.querySelector('.nb');
  return n.hidden ? 0 : +n.textContent;
}})()"""


async def main():
    failures = []

    def check(cond, msg):
        print(("PASS " if cond else "FAIL ") + msg)
        if not cond:
            failures.append(msg)

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=ARGS)
        ctx = await browser.new_context(
            viewport={"width": 1400, "height": 860},
            timezone_id="Asia/Taipei",  # GPX times are UTC; the comparison is shown in local time
            geolocation={"latitude": 24.6114, "longitude": 121.4874, "accuracy": 20},
            permissions=["geolocation"],
        )
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: errors.append("unexpected dialog: " + d.message))  # sandbox blocks dialogs

        await page.goto(URL, timeout=90000)
        await page.wait_for_function("window.__ready", timeout=60000)
        await page.evaluate("localStorage.removeItem('moto0102.notes')")

        name = await page.evaluate(FIRST_PIN)
        await page.wait_for_timeout(300)
        check(
            await page.evaluate("!!document.querySelector('#popc form.addlink')"), f"card for {name} has the link form"
        )

        url = "https://www.threads.com/@smoke/post/TEST"
        await page.fill("#popc input[name=u]", url)
        await page.click("#popc form.addlink button")
        await page.wait_for_timeout(300)
        check(url in await page.evaluate(MY_LINKS), "https link saved and listed")
        check(await page.evaluate(badge(name)) == 1, "pin badge shows 1")

        await page.fill("#popc input[name=u]", "javascript:alert(1)")
        await page.evaluate("document.querySelector('#popc form.addlink').requestSubmit()")
        await page.wait_for_timeout(300)
        check(len(await page.evaluate(MY_LINKS)) == 1, "non-https link rejected")

        await page.reload()
        await page.wait_for_function("window.__ready", timeout=60000)
        check(await page.evaluate(badge(name)) == 1, "link survives reload")

        await page.evaluate(FIRST_PIN)
        await page.wait_for_timeout(300)
        await page.click("#popc .mine button.rm")  # first click arms
        await page.wait_for_timeout(200)
        check(len(await page.evaluate(MY_LINKS)) == 1, "first click only arms delete")
        # dispatch directly: the card follows its pin every frame, so waiting for it to be "stable"
        # can outlast the 5 s confirm window on slow software-rendered CI
        await page.dispatch_event("#popc .mine button.rm.armed", "click")  # second click deletes
        await page.wait_for_timeout(300)
        check(await page.evaluate(MY_LINKS) == [], "second click deletes link")

        # ---- photos ----
        await page.click("#albbtn")
        files = [os.path.join(FIXTURES, f) for f in ("gps_777.jpg", "time_jiaoxi.jpg", "no_exif.jpg")]
        await page.set_input_files("#albfile", files)
        await page.wait_for_function("document.getElementById('toast').textContent.includes('已加入')", timeout=60000)
        groups = await page.evaluate(GROUPS)
        check("未歸位:1" in groups, f"photo without EXIF is unplaced {groups}")
        check(any(g.startswith("777") for g in groups), "GPS photo placed at the 777 sign")
        check(any(g.startswith("礁溪溫泉") for g in groups), "time-only photo placed at 礁溪")
        await page.set_input_files("#albfile", files[:1])
        await page.wait_for_timeout(1500)
        check("略過" in await page.evaluate("document.getElementById('toast').textContent"), "duplicate upload skipped")
        await page.reload()
        await page.wait_for_function("window.__ready", timeout=60000)
        await page.wait_for_timeout(1000)
        check(await page.evaluate("document.getElementById('albn').textContent") == "3", "photos survive reload")
        check(await page.evaluate("document.querySelectorAll('.phm').length") == 1, "GPS photo has a map marker")
        await page.click("#albbtn")
        await page.click("#albc .th >> nth=0")
        await page.click("#albdel")
        await page.dispatch_event("#albdel.armed", "click")
        await page.wait_for_timeout(1000)
        check(await page.evaluate("document.querySelectorAll('#albc .th').length") == 2, "photo deleted (two-step)")

        # ---- ride track (GPX) ----
        await page.evaluate("localStorage.setItem('moto0102.variant', JSON.stringify('beiyi'))")
        await page.set_input_files("#gpxin", os.path.join(FIXTURES, "ride_beiyi.gpx"))
        await page.wait_for_function("document.getElementById('toast').textContent.includes('已匯入')", timeout=60000)
        toast = await page.evaluate("document.getElementById('toast').textContent")
        check("照片改用實際軌跡" in toast, "time-only photo re-placed by the track")
        rows = await page.evaluate("[...document.querySelectorAll('#ride tr[data-i]')].map((r) => r.innerText)")
        check(len(rows) >= 5, f"plan comparison table has {len(rows)} rows")
        check(any("礁溪溫泉" in r and "沒經過" not in r for r in rows), "track visit found at 礁溪")
        await page.reload()
        await page.wait_for_function("window.__ready", timeout=60000)
        await page.wait_for_timeout(800)
        check("實際里程" in await page.evaluate("document.getElementById('ride').innerText"), "track survives reload")

        # ---- live location ----
        await page.click("#locbtn")
        await page.wait_for_function("document.getElementById('locinfo').innerText.includes('路線')", timeout=20000)
        check(
            "114" in await page.evaluate("document.getElementById('locinfo').innerText"),
            "blue dot placed at route km 114 (777)",
        )

        check(not errors, "no page errors" + (f": {errors}" if errors else ""))
        await browser.close()

    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
