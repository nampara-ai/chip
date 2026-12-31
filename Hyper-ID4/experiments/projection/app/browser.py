import os
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def reading(page):
    return (
        page.input_value("#beat"),
        page.text_content("#end"),
        page.text_content("#transfers"),
        page.locator(".num").all_text_contents(),
        page.input_value("#visibility"),
        page.input_value("#dwell"),
        page.locator("#targets [aria-pressed=true]").text_content(),
    )


def check(page, offset, words):
    before = reading(page)
    page.fill("#offset", str(offset))
    expect(page.locator("#comparison")).to_be_hidden()
    page.click("#probe button")
    expect(page.locator("#comparison")).to_contain_text(words)
    assert reading(page) == before


def inspect(page):
    return {name: int(value.replace(",", "")) for name, value in page.locator(
        "#extra .metric").evaluate_all("nodes=>nodes.map(n=>Array.from(n.children,c=>c.textContent))")}


def exercise(page):
    expect(page.locator("#live")).to_have_text("Paused")
    expect(page.locator('[data-plan="auto"]')).to_have_attribute("aria-pressed", "true")
    page.click('[data-jump="100000"]')
    expect(page.locator("#transfers")).to_have_text("233,343")
    expect(page.locator("#reduction")).to_be_visible()
    expect(page.locator("#explain")).to_contain_text("RAM[0] and RAM[1]")
    expect(page.locator("#parameters")).to_contain_text("27 clocks")
    expect(page.locator("#parameters")).to_contain_text("1 step")
    expect(page.locator("#key")).to_have_text("64 of 736 bits")
    page.click(".monitor summary")
    counts = inspect(page)
    assert counts["Clocks per CPU"] == 2700000
    assert counts["Guest steps"] == 21600000
    assert counts["Compiled steps"] > 0 and counts["Folded steps"] > 0
    assert sum(counts[k] for k in ("Explicit steps", "Compiled steps", "Folded steps")) == counts["Guest steps"]
    live, _, total, unit = page.text_content("#key").split()
    assert unit == "bits" and int(total) == 8*92 and 0 < int(live) < int(total)
    assert sum(int(x.split()[0]) for x in page.locator(".segments span").all_text_contents()) == int(total)
    page.click("#diagnostics summary")
    assert page.input_value("#offset") == "1048576"
    page.click("#probe button")
    expect(page.locator("#comparison")).to_contain_text("Projection and lockstep agree")
    check(page, 100001, "Match at +100,001 clocks (deadline)")
    assert inspect(page) == counts
    before = reading(page)
    for policy in ("legacy", "project", "auto"):
        page.click(f'[data-plan="{policy}"]')
        assert reading(page) == before
        expect(page.locator("#comparison")).to_be_hidden()
        expect(page.locator("#reduction")).to_be_hidden()
        page.click("#start")
        page.click('[data-jump="100000"]')
        assert reading(page) == before
        counts = inspect(page)
        if policy == "legacy":
            assert counts["Compiled steps"] == 0
            expect(page.locator("#reduction")).to_be_hidden()
        else:
            assert counts["Compiled steps"] > 0
            expect(page.locator("#reduction")).to_be_visible()
    page.click("#reset")
    page.click("#confirm")
    page.select_option("#visibility", "all")
    check(page, 0, "Match at +0 clocks (current beat)")
    expect(page.locator("#registers tr")).to_have_count(8)
    assert page.locator("#registers tr").first.locator("td").all_text_contents() == [
        "00", "0010", "0", "2011000000000000"]
    check(page, 18, "Match at +18 clocks (deadline)")
    check(page, 20, "Match at +19 clocks (public stop)")
    assert page.locator("#registers tr").first.locator("td").all_text_contents() == [
        "18", "0111", "2", "2111000000000000"]
    expect(page.locator("#comparison")).to_contain_text("6 transfers and 6 host signals")
    page.select_option("#visibility", "switches")
    check(page, 19, "6 transfers and 2 host signals")
    page.click("[data-id='6']")
    page.select_option("#visibility", "quiet")
    page.click('[data-jump="100000"]')
    check(page, 1048576, "Match at +1,048,576 clocks (deadline)")
    for width in (1440, 1080, 944, 700, 650, 460, 390, 360):
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert page.locator(".projection").evaluate("n=>n.scrollWidth<=n.clientWidth"), width
        assert page.locator(".projection button").evaluate_all("""buttons=>buttons.every(button=>{
            const b=button.getBoundingClientRect(),p=button.closest('.projection').getBoundingClientRect();
            return b.left>=p.left&&b.right<=p.right&&b.bottom<=p.bottom
        })"""), width
    page.tap('[data-plan="legacy"]')
    expect(page.locator('[data-plan="legacy"]')).to_have_attribute("aria-pressed", "true")
    check(page, 1024, "Match at +1,024 clocks (deadline)")


if __name__ == "__main__":
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "Projection.html").resolve(strict=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("HYPER_ID4_BROWSER"))
        page = browser.new_page(viewport={"width": 1360, "height": 960}, has_touch=True,
                                reduced_motion="reduce", offline=True)
        issues = []
        page.on("pageerror", lambda error: issues.append(str(error)))
        page.set_default_timeout(8000)
        page.goto(path.as_uri())
        exercise(page)
        assert not issues, issues
        browser.close()
    print("Projection compiler display, engine switch and clock probe passed")
