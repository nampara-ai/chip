import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright


def need(value,reason):
    if not value:
        raise ValueError(reason)


def check(page,width):
    page.set_viewport_size({"width":width,"height":930})
    def item(x):
        return page.locator("#"+x)
    def text(x):
        return item(x).inner_text()
    def valid():
        need(item("readout").is_visible() and "verified" in text("verified"),text("error"))
        need(page.evaluate("document.documentElement.scrollWidth<=innerWidth"),"page width")
    item("reset").click()
    valid()
    need(text("equal")=="All 92 bits agree" and text("cutA")=="32 clocks" and text("cutB")=="38 clocks","meeting")
    need("1 of 17" in text("reuse"),"index")
    if width in (390,1280):
        page.screenshot(path=str(Path(sys.argv[1])/f"lab{width}.png"),full_page=True)
    item("begin").click()
    need(text("equal")=="States differ","start")
    item("meeting").click()
    item("prev").click()
    need(item("clock").input_value()=="-1","back")
    item("next").click()
    item("alignment").select_option("absolute")
    need(item("clock").input_value()=="38" and text("equal")=="States differ","switch")
    item("edit").select_option("shift")
    need(text("cutA")==text("cutB")=="103 clocks" and "1 extra transfer." in text("receipt"),"lag")
    item("hundred").click()
    valid()
    need(text("equal")=="All 92 bits agree","far")
    item("stop").select_option("public")
    item("event").click()
    need("Public delivery" in text("receipt"),"public")
    item("edit").select_option("apart")
    need(item("meeting").is_disabled(),"separate")
    item("hundred").click()
    need(text("equal")=="States differ","preserved digit")
    item("rom").select_option("31")
    item("edit").select_option("interior")
    need(item("prev").is_disabled() and "0 of" in text("reuse"),"interior")
    valid()
    for invalid in ["-1","xyz","2.3","3"*129]:
        item("clock").fill(invalid)
        item("go").click()
        need(item("error").is_visible() and not item("readout").is_visible(),"validation")
    item("clock").fill("1,000")
    item("go").click()
    valid()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
    p=browser.new_page(offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("request",lambda r:errors.append(r.url) if not r.url.startswith("file:") else None)
    source=Path("Confluence.html").resolve()
    p.goto(source.as_uri())
    for width in (1280,960,820,680,540,390,320):
        check(p,width)
    need(not errors,errors)
    clean=source.read_text()
    fault=clean.replace("end.counts[j]+(v-at.counts[j])","v")
    need(clean!=fault,"mutation")
    x=browser.new_page(offline=True)
    x.set_content(fault)
    need("disagrees" in x.locator("#error").inner_text() and not x.locator("#lab").is_visible(),"missed fault")
    browser.close()
print("Seven offline viewport checks and wrong-prefix detection passed")
