import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "sdk"))
from isa import decode


def require(condition, detail):
    if not condition:
        raise AssertionError(detail)


def scenario(browser, url, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: require(request.url.startswith("file:"), request.url))
    page.goto(url)
    page.set_default_timeout(7000)

    def click(key):
        page.click("#" + key)

    def text(key):
        return page.inner_text("#" + key)

    def fits(selector):
        require(page.eval_on_selector(selector, "e=>e.scrollWidth<=e.clientWidth"), selector)

    def verify():
        click("verify")
        require(text("proof").startswith("Matched"), text("proof"))

    def jump(tick):
        page.fill("#tick", str(tick))
        page.press("#tick", "Enter")
        require(text("time") == f"{tick:,}", text("time"))

    fits("html")
    require(text("time") == "2,800" and text("steps") == "9,213", text("proof"))
    require(text("lookups") == "301" and "162 calls" in text("detail") and text("scalar") == "2,800", text("runs"))
    click("inspect")
    fits("#inspector")
    require("Feed A" in text("origin") and "2,766" in text("origin"), text("origin"))
    require(text("progress") == "0 / 40", text("progress"))
    click("step")
    require(text("pc") == "PC 01" and text("progress") == "1 / 40", text("pc"))
    require(page.inner_text("#regs .changed strong") == "1", text("regs"))
    click("back")
    require(text("pc") == "PC 00", text("pc"))
    click("end")
    require("result = 4" in text("outputs"), text("outputs"))
    page.click("#parameters summary")
    page.locator("#arguments select").first.select_option("0")
    require(text("origin") == "Custom inputs", text("origin"))
    click("end")
    require("result = F" in text("outputs") and "borrow = 1" in text("outputs"), text("outputs"))
    page.select_option("#routine", "call")
    click("end")
    require("result = 4" in text("outputs"), text("outputs"))
    page.click("#parameters summary")
    routines = page.locator("#routine option").count() - 1
    instructions = 0
    for index in range(routines):
        page.select_option("#routine", str(index))
        listing = page.eval_on_selector_all("#listing div", "rows=>rows.map(row=>[row.children[0].textContent,row.children[1].textContent,row.lastChild.textContent])")
        for pc, (address, byte, assembly) in enumerate(listing):
            require(int(address, 16) == pc and decode(int(byte, 16)) == assembly, (address, byte, assembly))
        instructions += len(listing)
        click("end")
        require(text("pc") == f"PC {len(listing)-1:02X}", text("pc"))
        require(page.is_disabled("#step") and "pending" not in text("outputs"), text("outputs"))
    click("close")
    click("seek")
    require(text("time") == "3,719" and page.is_hidden("#runs"), text("time"))
    verify()
    click("trace")
    require("3,719" in text("origin") and "edge" in page.locator("#routine option:checked").inner_text(), text("origin"))
    click("end")
    require("rise = 1" in text("outputs"), text("outputs"))
    click("close")
    click("previous")
    click("fork")
    click("gate0")
    verify()
    require("1 gate edit" in text("proof"), text("proof"))
    page.click('[data-jump="360000"]')
    verify()
    rows = text("comparisons").splitlines()
    require(rows == ["Original\t4,040\t12\t796", "Fork 1\t2,848\t0\t0"], rows)
    page.click("#edits button")
    require(text("time") == "3,718" and text("gate0") == "Held", text("time"))
    click("reset")
    require(page.is_disabled("#verify") and text("gate0") == "Open", text("gate0"))
    click("seek")
    require(text("time") == "0" and "No matching event" in text("message"), text("message"))
    click("tip")
    require(text("time") == "363,718" and text("gate0") == "Held", text("time"))
    page.select_option("#branch", "0")
    jump(50000)
    page.select_option("#window", "50000")
    verify()
    require("37,800 repeated ticks cover 6,384 calls" in text("detail"), text("detail"))
    require("266 lane hits cover 850 calls" in text("detail") and text("lookups") == "1,201", text("detail"))
    click("play")
    page.wait_for_function("document.querySelector('#time').textContent!=='50,000'")
    click("play")
    page.click('[data-jump="1000000000000"]')
    verify()
    require(text("scalar") == "50,000", text("runs"))
    click("reset")
    click("gate3")
    require(page.locator("#branch option").count() == 3, text("branch"))
    jump(1)
    verify()
    require(page.is_disabled("#trace") and text("steps") == "0", text("steps"))
    jump(1200000000000000000001)
    verify()
    fits("html")
    require(not errors, errors)
    page.close()
    return {"width": width, "height": height, "routines": routines, "disassembledBytes": instructions, "branches": rows}


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=sys.argv[2] if len(sys.argv) > 2 else None)
    url = Path(sys.argv[1]).resolve().as_uri()
    results = [scenario(browser, url, w, h) for w, h in [(1360, 950), (390, 850)]]
    print(json.dumps({"browser": browser.version, "cases": results}))
    browser.close()
