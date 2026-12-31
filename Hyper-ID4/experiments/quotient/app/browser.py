import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def need(test,reason):
    if not test:
        raise ValueError(reason)


def run(p,size):
    p.set_viewport_size(dict(width=size,height=970))
    item=p.locator
    def read(x):
        return item("#"+x).inner_text()
    def check():
        need(item("#result").is_visible(),read("error"))
        need("verified" in read("verified"),"unchecked endpoint")
        need(p.evaluate("document.documentElement.scrollWidth<=innerWidth"),"width")
    item("#reset").click()
    check()
    need(read("time")=="89" and read("leaves")=="272" and read("product")=="437,893,890,380,859,375","default")
    need(item("#a b").first.inner_text()=="0" and item("#b b").first.inner_text()=="8","pair")
    if size in (390,1280):
        p.screenshot(path=str(Path(sys.argv[1])/f"lab{size}.png"),full_page=True)
    item("[data-pick=again]").click()
    need(int(read("other"))-int(read("time"))==100,"future")
    item("#mode").select_option("dead")
    need(read("difference").startswith("0 /"),"erasure")
    item("#prev").click()
    need(read("difference").startswith("1 /") and read("time")=="88","prewrite")
    item("#next").click()
    check()
    item("#b button").nth(7).click()
    need(item("#focus").input_value()=="7","selection")
    item("[data-pick=wide]").click()
    check()
    need(read("time").replace(",","")=="1"+"0"*100,"wide")
    item("#rom").select_option("23")
    item("#mode").select_option("live")
    check()
    item("#target").fill("-1")
    item("#go").click()
    need(item("#error").is_visible() and not item("#result").is_visible(),"input")
    item("#target").fill("0")
    item("#go").click()
    need(item("#prev").is_disabled(),"zero")
    check()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
    p=browser.new_page(offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("request",lambda r:errors.append(r.url) if not r.url.startswith("file:") else None)
    p.goto(Path("Quotient.html").resolve().as_uri())
    for size in [1280,960,820,680,440,390,320]:
        run(p,size)
    need(not errors,errors)
    code=Path("Quotient.html").read_text()
    edited=code.replace("v-head.counts[j]","v-head.counts[j]+1n")
    need(edited!=code,"mutation")
    p=browser.new_page(offline=True)
    p.set_content(edited)
    p.locator("[data-pick=wide]").click()
    need(p.locator("#error").is_visible() and not p.locator("#result").is_visible(),"undetected mismatch")
    browser.close()
print("Offline controls, scalar check mutation and seven viewport widths passed")
