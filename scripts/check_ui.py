"""Browser smoke test for the lab UI. Needs `pip install playwright` + Chrome (see `make check-ui`).

Env: LAB_URL (default http://localhost:8080), BROWSER (firefox or chrome, default firefox). Creates and deletes a few objects in the default namespace.
"""
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("LAB_URL", "http://localhost:8080")
BROWSER = os.environ.get("BROWSER", "firefox").lower()
if BROWSER not in ("firefox", "chrome"):
    sys.exit("BROWSER must be 'firefox' or 'chrome'")
failures = []


def check(ok, msg):
    print(("PASS " if ok else "FAIL ") + msg)
    if not ok:
        failures.append(msg)


def run(pg, cmd, wait=4000):
    pg.fill("#in", cmd)
    pg.press("#in", "Enter")
    pg.wait_for_timeout(wait)


with sync_playwright() as p:
    b = p.firefox.launch() if BROWSER == "firefox" else p.chromium.launch(channel="chrome")
    print(f"Testing in {BROWSER}")
    pg = b.new_page(viewport={"width": 1500, "height": 950})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))

    pg.goto(URL + "/")
    pg.wait_for_timeout(1000)
    check(not pg.locator("details.lesson").first.is_visible(), "home page does not show labs")

    pg.goto(URL + "/#/lab")
    pg.wait_for_timeout(1500)
    lessons = pg.locator("details.lesson")
    check(lessons.count() >= 25, f"lessons rendered ({lessons.count()})")
    check(pg.locator(".lvl").count() >= 25, "difficulty tags shown")
    check(pg.locator("#legend").is_visible(), "legend visible")
    check(pg.locator("#nodes > *").count() == 3, "3 node cards")

    lessons.nth(11).locator("summary").click()
    pg.wait_for_timeout(400)
    check(lessons.nth(11).locator(".editor").count() >= 1, "editor shown in Declarative YAML")

    pg.fill("#search", "rollback")
    pg.wait_for_timeout(300)
    vis = sum(1 for i in range(lessons.count()) if lessons.nth(i).is_visible())
    check(0 < vis < lessons.count(), f"search filters lessons ({vis} match)")
    pg.fill("#search", "")
    pg.wait_for_timeout(300)

    pg.locator("details.lesson").nth(0).evaluate("d => d.open = true")
    verb = pg.locator("details.lesson").nth(0).locator(".tk.verb").first
    verb.hover()
    pg.wait_for_timeout(300)
    check(pg.locator("#tip").is_visible() and len(pg.locator("#tip").inner_text()) > 10, "hovering a command word shows an explanation")

    pg.locator("details.lesson").nth(0).locator(".play").click()
    try:
        pg.wait_for_function("document.querySelector('details.lesson .badge.full')", timeout=90000)
        check(True, "Play this lesson completes lesson 1")
    except Exception:
        check(False, "Play this lesson completes lesson 1")
    pg.wait_for_function("!document.querySelector('button.play.on')", timeout=30000)

    run(pg, "kubectl create deployment ui-web --image=nginx:1.30 --replicas=2", 8000)
    check(pg.locator("#out").inner_text().count("ui-web") >= 1, "terminal shows command output")
    check(pg.locator("#deps").inner_text().count("ui-web") >= 1, "deployment card appears")
    check(pg.locator("#nodes .pod").count() >= 1, "pods appear on nodes")
    changes = pg.locator("#changes").inner_text()
    check("NEW" in changes and "ui-web" in changes, "What changed lists the new objects")

    run(pg, "kubectl autoscale deployment ui-web --min=2 --max=3 --cpu=50%")
    check("ui-web" in pg.locator("#deps").inner_text(), "HPA keeps deployment visible")

    run(pg, "kubectl delete hpa,deployment ui-web --ignore-not-found", 6000)
    check("ui-web" not in pg.locator("#deps").inner_text(), "cards removed after delete")
    check("GONE" in pg.locator("#changes").inner_text(), "What changed shows removals")

    run(pg, "kubectl create deployment ui-reset --image=nginx:1.30", 6000)
    pg.on("dialog", lambda d: d.accept())
    pg.click("#reset")
    pg.wait_for_timeout(15000)
    check("ui-reset" not in pg.locator("#deps").inner_text(), "Reset cluster removes what was created")
    check("Cluster reset" in pg.locator("#out").inner_text(), "Reset prints a summary")

    run(pg, "rm -rf /")
    check("not part of the course" in pg.locator("#out").inner_text().lower(), "disallowed command rejected")

    run(pg, "clear", 500)
    check("ui-web" not in pg.locator("#out").inner_text(), "clear empties terminal")

    check(not errs, f"no JS errors {errs}")
    b.close()

print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
