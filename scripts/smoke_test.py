"""Headless smoke test for index.html (run with: npm run smoke).

Checks that the page boots without JS errors, a POI card opens, and the
"我的連結" flow works end to end: add an https link -> list + pin badge,
reject non-https, survive a reload (localStorage), delete by id.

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
        page = await (await browser.new_context(viewport={"width": 1400, "height": 860})).new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))  # accept the delete confirm()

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
        await page.click("#popc .mine button.rm")
        await page.wait_for_timeout(300)
        check(await page.evaluate(MY_LINKS) == [], "link deleted")

        check(not errors, "no page errors" + (f": {errors}" if errors else ""))
        await browser.close()

    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
