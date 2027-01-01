import json
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def run(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(e))
    page.goto(url)
    page.wait_for_selector("#network .station")
    locate = page.locator

    def watch(text):
        page.locator("#status").filter(has_text=text).wait_for()

    def state():
        return json.loads(page.locator("#raw").text_content())["state"]

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert page.locator("#error").text_content() == ""

    def action(locator):
        with page.expect_response(lambda r: r.url.endswith("/api")) as result:
            locator.click()
        assert result.value.ok
        page.wait_for_selector('#console[aria-busy="false"]')
        fits()

    fits()
    action(locate("#jump button"))
    assert state()["t"] == "120"
    action(locate("#fork"))
    action(page.get_by_role("button", name="Fail", exact=True))
    action(locate("#search button"))
    watch("Dispatch blocked")
    assert state()["parts"][2]["packing"] is False
    action(locate("#check"))
    watch("Direct replay matched")
    action(page.get_by_role("button", name="Repair", exact=True))
    action(locate("#step"))
    action(locate("#undo"))
    action(page.get_by_role("button", name="Original", exact=True))
    assert state()["t"] == "120"
    action(locate("#grid"))
    action(locate("#search button"))
    watch("Feeder blocked")
    assert state()["parts"][1]["q"] == 1
    locate("#network .station").nth(1).click()
    action(page.get_by_role("button", name="Start Running"))
    assert state()["parts"][1]["q"] == 0
    action(locate("#search button"))
    watch("Industry pulse")
    action(locate("#check"))
    watch("Direct replay matched")
    start = locate("#tick").text_content()
    locate("#play").click()
    expect(locate("#tick")).not_to_have_text(start)
    locate("#play").click()
    page.wait_for_selector('#console[aria-busy="false"]')
    saved = state()
    locate("#factory").click()
    assert state()["t"] == "120"
    locate("#grid").click()
    assert state() == saved
    action(locate("#reset"))
    assert state()["t"] == "0"
    action(locate("#long"))
    assert state()["t"] == "1000000"
    assert locate("#check").is_disabled()
    action(locate("#cascade"))
    action(locate("#search button"))
    assert state()["t"] == str(7*101*103*107+9)
    action(locate("#undo"))
    action(locate("#long"))
    assert state()["t"] == str(10**18)
    assert state()["parts"][-1]["pulses"] == str((10**18-9)//(7*101*103*107))
    assert locate("#route").text_content() == "Hierarchy"
    assert locate("#check").is_disabled()
    action(locate("#fork"))
    action(page.get_by_role("button", name="Start Armed"))
    action(locate("#search button"))
    watch("Totalizer pulse")
    assert state()["t"] == str(10**18+4)
    action(locate("#check"))
    watch("Direct replay matched")
    action(page.get_by_role("button", name="Original", exact=True))
    assert state()["t"] == str(10**18)
    action(locate("#undo"))
    locate("#ticks").fill("9007199254740993")
    action(locate("#jump button"))
    assert state()["t"] == "9007199254740993"
    assert state()["parts"][-1]["pulses"] == str((9007199254740993-9)//(7*101*103*107))

    assert not errors, errors


with subprocess.Popen(["node", "server.js", "0"], cwd=Path(__file__).resolve().parent,
                      stdout=subprocess.PIPE, text=True) as server:
    try:
        address = server.stdout.readline().strip().split()[-1]
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else None)
            for width, height in [(1280, 840), (390, 844)]:
                page = browser.new_page(viewport={"width": width, "height": height})
                page.set_default_timeout(6000)
                run(page, address)
                page.close()
            browser.close()
    finally:
        server.terminate()
print("Strata desktop and phone browser checks passed")
