import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def screen(page):
    return (
        page.input_value("#beat"),
        page.text_content("#end"),
        page.text_content("#transfers"),
        page.locator(".num").all_text_contents(),
        page.input_value("#dwell"),
        page.input_value("#visibility"),
        page.locator("#targets [aria-pressed=true]").text_content(),
    )


def test_actions(page):
    expect(page.locator("#live")).to_have_text("Paused")
    expect(page.locator("#fleet")).to_have_text("8")
    expect(page.locator("#station")).to_have_text("West Fork")
    page.click("#step")
    assert screen(page) == ("1", "/ 1", "6", list("21100121"), "3", "quiet", "Stone Mill")
    page.click("#stop5 .number")
    expect(page.locator("#station")).to_have_text("East Fork")
    page.click("#previous")
    expect(page.locator("#station")).to_have_text("Hillcrest")
    expect(page.locator("#remove")).to_be_disabled()
    page.click("#next")
    expect(page.locator("#station")).to_have_text("East Fork")
    page.locator("#stop1").press("Enter")
    page.click("[data-id='6']")
    expect(page.locator("#link16 .active")).to_be_visible()
    expect(page.locator("#link12 .active")).to_be_hidden()
    page.click("#hold")
    expect(page.locator("#stop1 .held")).to_be_visible()
    page.click("#hold")
    expect(page.locator("#stop1 .held")).to_be_hidden()
    page.click("#add")
    expect(page.locator("#fleet")).to_have_text("9")
    expect(page.locator("#queue")).to_have_text("2")
    page.click("#remove")
    expect(page.locator("#fleet")).to_have_text("8")
    page.locator("#dwell").press("ArrowRight")
    expect(page.locator("#duration")).to_have_text("4 beats")
    page.select_option("#visibility", "switches")
    page.click("[data-jump='100']")
    expect(page.locator("#beat")).to_have_value("101")
    expect(page.locator("#clocks")).to_have_text("2,727 clocks")
    assert int(page.locator("#metrics strong").last.text_content()) > 0
    at_end = screen(page)
    assert at_end[-3:] == ("4", "switches", "East Quay")
    page.click("#start")
    assert screen(page) == ("0", "/ 101", "0", list("21011120"), "3", "quiet", "Stone Mill")
    page.fill("#beat", "1")
    page.press("#beat", "Enter")
    assert screen(page) == ("1", "/ 101", "6", list("21100121"), "4", "switches", "East Quay")
    page.click("#finish")
    assert screen(page) == at_end
    page.locator("#seek").press("Home")
    expect(page.locator("#beat")).to_have_value("0")
    page.click("#step")
    page.click("[data-jump='100']")
    assert screen(page) == at_end
    page.reload()
    assert screen(page) == at_end
    return at_end


def test_snapshots(page, expected):
    with TemporaryDirectory() as tmp:
        snapshot = Path(tmp) / "dispatch.json"
        with page.expect_download() as event:
            page.click("#export")
        event.value.save_as(snapshot)
        payload = json.loads(snapshot.read_text())
        assert payload["data"][2:4] == [101, 101]
        page.click("#reset")
        page.click("#confirm")
        expect(page.locator("#end")).to_have_text("/ 0")
        page.set_input_files("#file", snapshot)
        page.click("#confirm")
        assert screen(page) == expected
        payload["data"][2] = 100
        snapshot.write_text(json.dumps(payload))
        page.set_input_files("#file", snapshot)
        page.click("#confirm")
        expect(page.locator("#title")).to_have_text("Invalid snapshot")
        page.click("#confirm")
        assert screen(page) == expected
    page.click("#start")
    page.click("#hold")
    page.click("#cancel")
    expect(page.locator("#end")).to_have_text("/ 101")
    expect(page.locator("#stop1 .held")).to_be_hidden()
    page.click("#hold")
    page.click("#confirm")
    expect(page.locator("#end")).to_have_text("/ 0")
    expect(page.locator("#stop1 .held")).to_be_visible()
    page.reload()
    expect(page.locator("#stop1 .held")).to_be_visible()


def test_harbor(page):
    page.click("#reset")
    page.click("#confirm")
    page.click("[data-id='6']")
    page.click("#stop5 .number")
    page.click("[data-id='2']")
    page.click("#stop7 .number")
    page.click("#hold")
    page.click("[data-jump='100']")
    assert page.locator(".num").all_text_contents() == list("00000008")
    page.click("#hold")
    page.click("#step")
    assert page.locator(".num").all_text_contents() == list("00001007")


def test_map(page):
    page.click("#reset")
    page.click("#confirm")
    page.click("#zoomIn")
    view = page.get_attribute("#map", "viewBox")
    assert float(view.split()[2]) < 960
    page.click("#fit")
    expect(page.locator("#map")).to_have_attribute("viewBox", "0 0 960 576")
    page.click("[data-jump='100000']")
    expect(page.locator("#beat")).to_have_value("100000")
    expect(page.locator("#fleet")).to_have_text("8")
    assert sum(map(int, page.locator(".num").all_text_contents())) == 8
    for width in (1360, 1000, 840, 650, 390, 360):
        page.set_viewport_size({"width": width, "height": 820})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert page.locator(".number").evaluate_all("""nodes => nodes.every(node => {
            const box = node.getBoundingClientRect()
            return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2) === node
        })"""), width
    page.tap("#stop4 .number")
    expect(page.locator("#station")).to_have_text("Hillcrest")
    page.click("#reset")
    page.click("#confirm")
    page.click("[data-speed='4']")
    expect(page.locator("[data-speed='4']")).to_have_attribute("aria-pressed", "true")
    page.evaluate("""()=>{
        const button = document.querySelector('#play')
        button.click()
        button.click()
    }""")
    expect(page.locator("#rolling > g")).to_have_count(18)
    expect(page.locator("#beat")).to_have_value("1")
    expect(page.locator("#live")).to_have_text("Paused")


def test_motion(page):
    page.click("#reset")
    page.click("#confirm")
    page.clock.install(time=datetime(2026, 1, 1, tzinfo=timezone.utc))
    page.clock.pause_at(datetime(2026, 1, 1, 1, tzinfo=timezone.utc))
    page.reload()
    page.evaluate("""() => {
        const request = window.requestAnimationFrame.bind(window)
        window.framesRequested = 0
        window.requestAnimationFrame = tick => { window.framesRequested++; return request(tick) }
        document.querySelector("#play").click()
    }""")
    page.clock.run_for(320)
    car = page.locator("#rolling > g").last
    before = car.get_attribute("transform")
    page.clock.run_for(180)
    after = car.get_attribute("transform")
    assert before and after and before != after
    page.evaluate("document.querySelector('#play').click()")
    count = page.evaluate("window.framesRequested")
    assert count > 0
    page.clock.run_for(3000)
    assert page.evaluate("window.framesRequested") == count
    assert car.get_attribute("transform") == after
    assert page.input_value("#beat") == "1"
    page.evaluate("document.querySelector('[data-speed=\"4\"]').click()")
    page.evaluate("document.querySelector('#play').click()")
    page.clock.run_for(640)
    assert page.input_value("#beat") == "4"
    page.evaluate("document.querySelector('#play').click()")


def main():
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("index.html")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("HYPER_ID4_BROWSER"))
        context = browser.new_context(viewport={"width": 1360, "height": 960}, has_touch=True,
                                      reduced_motion="reduce", offline=True)
        page = context.new_page()
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(target.resolve(strict=True).as_uri())
        expected = test_actions(page)
        test_snapshots(page, expected)
        test_harbor(page)
        test_map(page)
        test_motion(page)
        assert not errors, errors
        context.close()
        browser.close()
        print("Dispatch offline UI passed", target.name)


if __name__ == "__main__":
    main()
