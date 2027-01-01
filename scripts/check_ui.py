"""Browser smoke test for the Angular lab UI (see `make check-ui`).

Env: LAB_URL (default http://localhost:8080), BROWSER=firefox|chrome (default firefox),
SIZE=large|small (default large; small is a narrow window, not device emulation). Uses the 'services' lesson, which needs a deployment
prepared automatically, and cleans up afterwards.
"""
import os
import sys

from playwright.sync_api import TimeoutError, sync_playwright

URL = os.environ.get("LAB_URL", "http://localhost:8080")
BROWSER = os.environ.get("BROWSER", "firefox").lower()
SIZE = os.environ.get("SIZE", "large").lower()
if BROWSER not in ("firefox", "chrome") or SIZE not in ("large", "small"):
    sys.exit("BROWSER must be firefox|chrome and SIZE large|small")
SMALL = SIZE == "small"
failures = []


def check(ok, msg):
    print(("PASS " if ok else "FAIL ") + msg)
    if not ok:
        failures.append(msg)


def ready(pg, timeout=240000):
    pg.wait_for_selector(".prep.ok", timeout=timeout)


def eventually(pg, js):
    """True once the JS condition holds; Angular renders asynchronously, so don't check straight after a key press."""
    try:
        pg.wait_for_function(js, timeout=5000)
        return True
    except TimeoutError:
        return False


def goto_lab(pg):
    if SMALL:
        pg.click("[role=tab]:has-text('Lab')")


def run(pg, cmd, wait=4000):
    goto_lab(pg)
    pg.fill(".in", cmd)
    pg.press(".in", "Enter")
    pg.wait_for_timeout(wait)


with sync_playwright() as p:
    if BROWSER == "firefox":
        b = p.firefox.launch()
    else:
        b = p.chromium.launch(channel="chrome")
    print(f"Testing in {BROWSER} ({SIZE} screen)")
    kw = {"viewport": {"width": 390, "height": 800}} if SMALL else {"viewport": {"width": 1400, "height": 900}}
    pg = b.new_context(**kw).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    shot = lambda n: pg.screenshot(path=f"/tmp/ui-{BROWSER}-{SIZE}-{n}.png")

    pg.goto(URL + "/")
    pg.wait_for_selector(".hero")
    check(pg.locator(".card").count() >= 3, "home shows info cards")
    check(pg.locator(".pcard").count() == 5 and pg.locator(".lcard").count() == 0, "home lists 5 parts, not lessons")
    check(pg.locator("text=I know the basics").count() == 0, "no skip buttons on home")
    check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "home has no horizontal overflow")
    shot("home")

    pg.locator(".pcard .btn").first.click()
    pg.wait_for_url("**/lessons?part=1")
    pg.wait_for_selector(".lcard")
    check(pg.locator(".lcard").count() == 4 and pg.locator(".part-head").count() == 1, "home Start opens that part's lessons page")
    check(pg.locator(".lcard .ldesc").first.inner_text().strip() != "", "lesson cards have a description")

    pg.goto(URL + "/lessons")
    pg.wait_for_selector(".lcard")
    check(pg.locator(".lcard").count() >= 25, f"lessons listed ({pg.locator('.lcard').count()})")
    check(pg.locator(".part-head").count() == 4, "4 parts")
    check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "lessons page has no horizontal overflow")
    shot("lessons")
    everything = pg.locator(".lcard").count()
    pg.keyboard.press("/")
    check(eventually(pg, "document.activeElement.matches('input.search')"), "/ focuses the lesson search")
    pg.keyboard.type("rollback")
    check(eventually(pg, f"(n => n > 0 && n < {everything})(document.querySelectorAll('.lcard').length)"), "search filters the lessons")
    pg.keyboard.press("Escape")
    pg.keyboard.press("?")
    check(eventually(pg, "!!document.querySelector('.sheet')"), "? opens the keyboard shortcuts")
    pg.keyboard.press("Escape")
    check(eventually(pg, "!document.querySelector('.sheet')"), "Esc closes the keyboard shortcuts")
    pg.goto(URL + "/lessons")
    pg.wait_for_selector(".lcard")

    pg.locator(".lcard", has_text="Services").first.locator(".btn").click()
    pg.wait_for_url("**/lessons/services")
    pg.wait_for_selector(".prep", timeout=10000)
    check(pg.locator(".prep").count() >= 1, "prepare banner appears")
    ready(pg)
    check(True, "lesson prepared (setup deployment ready)")
    check(pg.locator(".crumbs").count() >= 1, "breadcrumb shown")
    shot("lesson")

    if not SMALL:
        tk = pg.locator(".tk").first
        tk.hover()
        pg.wait_for_timeout(300)
        check(pg.locator("#tip, .tip").first.is_visible(), "hovering a command word shows a tooltip")

    goto_lab(pg)
    pg.wait_for_selector(".pod", timeout=15000)
    check(pg.locator(".pod").count() >= 1, "setup pods visible in cluster view")
    run(pg, "kubectl get deployments")
    check("web" in pg.locator(".out").inner_text(), "terminal shows the setup deployment")
    run(pg, "kubectl expose deployment web --port=80", 6000)
    check("exposed" in pg.locator(".out").inner_text(), "terminal shows command output")
    shot("lab")

    run(pg, "rm -rf /")
    check("not part of the course" in pg.locator(".out").inner_text().lower(), "disallowed command rejected")

    if not SMALL:
        pg.locator(".btn.play").click()
        pg.wait_for_selector(".btn.play.on", timeout=20000)
        pg.locator(".btn.play").click()
        pg.wait_for_selector(".btn.play:not(.on)", timeout=90000)
        check(True, "Play starts and can be stopped")

    if SMALL:
        pg.click("[role=tab]:has-text('Lesson')")
    pg.locator("button:has-text('Finish')").click()
    pg.wait_for_url("**/lessons?part=1", timeout=240000)
    check(True, "Finish & clean up returns to the lessons page, not the next lesson")
    pg.goto(URL + "/playground")
    ready(pg)
    pg.wait_for_timeout(3000)
    check(pg.locator(".pod").count() == 0, "no pods left after cleanup")

    check(True, "playground loads")
    shot("playground")

    pg.goto(URL + "/nope")
    pg.wait_for_selector(".hero")
    check(pg.url.rstrip("/") == URL, "unknown route redirects home")

    check(not errs, f"no JS errors {errs}")
    b.close()

print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
