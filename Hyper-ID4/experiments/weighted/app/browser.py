import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from sdk.isa import decode


def reading(page, name):
    return int(page.text_content("#" + name).replace(",", ""))


def check(page):
    expect(page.locator("#error")).to_be_hidden()
    expect(page.locator("#match")).to_have_text("92 bits match")
    total = sum(reading(page, name) for name in ("explicit", "compiled", "folded"))
    assert total == reading(page, "clock")
    assert len(page.locator("#ram .cell").all()) == 16
    assert len(page.locator("#regs .cell").all()) == 4
    assert len(page.locator("#flags .cell").all()) == 4
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("""Array.from(document.querySelectorAll('.scope,.metrics,.work,#controls,#policies,.inspect'))
                               .every(el=>el.scrollWidth<=el.clientWidth+1)""")


def inspect(page, cursor):
    page.fill("#cursor", str(cursor))
    page.click("#go")
    check(page)


def exercise(page, build):
    check(page)
    page.screenshot(path=build / "desktop.png", full_page=True)
    assert reading(page, "rounds") == 4103
    assert reading(page, "clock") == 5*4103 + 4*((4103+8)//16) + 3*((4103+248)//256) + 6
    expect(page.locator("#offset")).to_have_text("6 / 12")
    expect(page.locator("#nextOp")).to_have_text("ST 1")
    labels = page.evaluate("""Array.from({length:256}, (_,op)=>{
        const {word,arg}=ClockOracle.describe(op);
        return (word+' '+arg).trim();
    })""")
    assert labels == [decode(op) for op in range(256)]
    assert page.locator("#path button.done").count() == 6
    assert page.locator("#chart button").count() == 33
    page.click("#path button:nth-child(4)")
    check(page)
    expect(page.locator("#offset")).to_have_text("3 / 12")
    expect(page.locator("#pc")).to_have_text("03")
    page.click("#chart button[aria-current]")
    expect(page.locator("#offset")).to_have_text("0 / 12")
    page.click("#next")
    expect(page.locator("#offset")).to_have_text("0 / 5")
    page.click("#minus")
    expect(page.locator("#offset")).to_have_text("11 / 12")
    page.click("#plus")
    expect(page.locator("#offset")).to_have_text("0 / 5")
    page.click("#prev")
    expect(page.locator("#offset")).to_have_text("0 / 12")
    for policy in ("auto", "auto2", "projection", "dispatch", "weighted"):
        page.click(f'[data-policy="{policy}"]')
        check(page)
        expect(page.locator(f'[data-policy="{policy}"]')).to_have_attribute("aria-pressed", "true")
        assert reading(page, "rounds") == 4103
    page.click("#diagnose")
    expect(page.locator("#body")).to_contain_text("Setup estimate")
    page.fill("#uses", "31")
    page.click("#body .outline")
    check(page)
    for count in ("31", "30"):
        page.click("#diagnose")
        expect(page.locator('dt:text-is("Remaining requests") + dd')).to_have_text(count)
        page.click("#details .primary")
        page.click("#go")
        check(page)
    page.click('[data-policy="auto2"]')
    page.click("#diagnose")
    expect(page.locator('dt:text-is("Forecast model") + dd')).to_have_text("Auto 2")
    cap = int(page.locator('dt:text-is("Model limit in clocks") + dd').text_content().replace(",", ""))
    assert cap == page.evaluate("ClockSelection.cap")
    page.click("#details .primary")
    page.select_option("#unit", value="round")
    check(page)
    expect(page.locator("#mode")).to_have_text("Weighted")
    page.select_option("#unit", value="clock")
    inspect(page, cap+1)
    expect(page.locator("#mode")).to_have_text("Weighted")
    page.click("#diagnose")
    expect(page.locator('dt:text-is("Remaining requests") + dd')).to_have_text("28")
    page.click("#details .primary")
    page.click('[data-policy="weighted"]')
    page.click("#guide")
    expect(page.locator("#body")).to_contain_text("92 bits")
    page.click("#details .primary")
    for i, (seed, first) in enumerate([("FFF", 12), ("000", 14), ("0F", 5)]):
        page.select_option("#program", value=str(i))
        page.select_option("#unit", value="round")
        page.fill("#seed", seed)
        inspect(page, 1)
        assert reading(page, "clock") == first
        assert reading(page, "rounds") == 1
        page.click("#max")
        check(page)
        assert reading(page, "rounds") == 2**40
        page.select_option("#unit", value="clock")
        page.click("#max")
        check(page)
        assert reading(page, "clock") == 2**48
        assert reading(page, "folded") > 0
        expect(page.locator("#plus")).to_be_disabled()
    page.select_option("#unit", value="round")
    expect(page.locator("#error")).to_contain_text("round limit")
    inspect(page, 1)
    page.fill("#cursor", "4.8")
    page.click("#go")
    expect(page.locator("#error")).to_contain_text("whole number")
    assert reading(page, "rounds") == 1
    page.click("#reset")
    page.select_option("#program", value="3")
    expect(page.locator("#romDialog")).to_be_visible()
    page.fill("#rom", "a")
    page.click("#editor .primary")
    expect(page.locator("#editError")).to_contain_text("pairs")
    page.fill("#rom", "00 F0 00")
    page.click("#editor .primary")
    expect(page.locator("#editError")).to_contain_text("divide")
    page.fill("#rom", "00 F0")
    page.uncheck("#tile")
    page.fill("#startRegs", "4321")
    page.fill("#startRAM", "0123456789abcdef")
    page.fill("#startFlags", "F")
    page.click("#editor .primary")
    check(page)
    assert page.locator("#regs span").all_text_contents() == list("1234")
    assert page.locator("#ram span").all_text_contents() == list("0123456789ABCDEF")
    page.select_option("#unit", value="round")
    inspect(page, 10)
    assert reading(page, "clock") == 256
    assert reading(page, "rounds") == 0
    expect(page.locator("#equation")).to_contain_text("cut")
    page.select_option("#unit", value="clock")
    inspect(page, 65536)
    assert reading(page, "clock") == 65536
    assert reading(page, "rounds") == 0
    expect(page.locator("#pathTitle")).to_have_text("After the cut")
    page.click("#edit")
    page.fill("#rom", "ff")
    page.check("#tile")
    page.fill("#startPC", "FE")
    page.click("#editor .primary")
    inspect(page, "65,536")
    assert reading(page, "rounds") == 65536
    expect(page.locator("#pc")).to_have_text("FE")
    page.click("#reset")
    for width in (1120, 890, 768, 640, 390, 320):
        page.set_viewport_size({"width": width, "height": 820})
        page.click("#reset")
        check(page)
        if width == 390:
            page.screenshot(path=build / "mobile.png", full_page=True)
        page.click("#max")
        check(page)
        page.select_option("#program", value="1")
        check(page)


def main():
    url = Path(sys.argv[1]).resolve().as_uri()
    build = Path(sys.argv[2])
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
        page = browser.new_page(offline=True, viewport={"width": 1360, "height": 1024})
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("request", lambda req: errors.append(req.url) if req.url != url else None)
        page.goto(url)
        exercise(page, build)
        assert not errors, errors
        browser.close()
    print("Clockwork offline UI passed for three presets, custom ROMs, five policies and seven widths")


if __name__ == "__main__":
    main()
