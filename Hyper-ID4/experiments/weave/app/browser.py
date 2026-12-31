import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright


def need(value, message):
    if not value:
        raise ValueError(message)


def exercise(page, width):
    def get(name):
        return page.locator("#"+name)
    def text(name):
        return get(name).inner_text()
    def check():
        need(page.evaluate("document.documentElement.scrollWidth<=innerWidth"),"page overflow")
        need(not get("error").is_visible(),text("error"))
        need("match" in text("verified"),"scalar status")
    page.set_viewport_size(dict(width=width, height=930))
    page.reload()
    check()
    need(text("status")=="Paused" and text("index")=="96","motion preference")
    if width in (1280,390):
        page.screenshot(path=str(Path(sys.argv[1])/f"scope{width}.png"),full_page=True)
    get("spot").press("ArrowLeft")
    need(text("index")=="95","scrub")
    get("traces").click(position={"x":10,"y":20})
    need(int(text("index"))<10,"trace")
    get("run").click()
    page.wait_for_function("document.getElementById('spot').max>99")
    get("run").click()
    need(text("status")=="Paused","pause")
    get("reset").click()
    need(text("index")=="0" and get("replay").is_disabled(),"reset")
    get("wave").select_option("flat")
    get("turns").press("Home")
    get("drive").press("End")
    get("step").click()
    need(text("index")=="1" and text("phase")=="1" and text("value")=="+15","single return")
    get("pulse").click()
    need(text("index")=="2" and text("phase")=="10","phase flip")
    get("turns").press("End")
    get("drive").press("Home")
    get("wave").select_option("ramp")
    get("step").click()
    need(text("index")=="3" and text("length")=="512" and text("amplitude")=="-15","long sample")
    status=text("totals"),text("summary"),text("details")
    get("replay").click()
    page.wait_for_function("document.getElementById('replayStatus').textContent.includes('verified')")
    need(status==(text("totals"),text("summary"),text("details")),"replay")
    check()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
    source=Path("Weave.html").resolve()
    p=browser.new_page(offline=True,reduced_motion="reduce")
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("request",lambda r:errors.append(r.url) if not r.url.startswith("file:") else None)
    p.goto(source.as_uri())
    for width in (1280,960,820,680,540,390,320):
        exercise(p,width)
    need(not errors,errors)
    clean=source.read_text()
    for target,edit,replay in [
        ("check(q,z,event.turns);","z.counts[1]++;check(q,z,event.turns);",False),
        ("Scope.verify(actual,original);","actual.pulses++;Scope.verify(actual,original);",True),
    ]:
        need(clean.count(target)==1,"mutation")
        page=browser.new_page(offline=True,reduced_motion="reduce")
        page.set_content(clean.replace(target,edit))
        if replay:
            page.locator("#replay").click()
        page.wait_for_selector("#error")
        need(page.locator("#status").inner_text()=="Stopped" and page.locator("#run").is_disabled(),"failure visibility")
        need(("Replay diverged" if replay else "Scalar mismatch") in page.locator("#error").inner_text(),"diagnosis")
    browser.close()
print("Seven offline widths, live controls, replay and two injected failures passed")
