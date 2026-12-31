from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright

def need(check,message):
    if not check:
        raise ValueError(message)

def test(p,width):
    p.set_viewport_size(dict(width=width,height=1000))
    item=p.locator
    def text(selector):
        return item(selector).inner_text()
    def checked():
        need(item("#result").is_visible(),text("#error"))
        need("verified" in text("#verified"),"no check")
        need(p.evaluate("document.documentElement.scrollWidth<=innerWidth"),"overflow")
    item("#reset").click()
    checked()
    need(text("#time")=="94" and text("#live b >> nth=0")=="F" and text("#silent b >> nth=0")=="7","wire")
    if width in (390,1280):
        p.screenshot(path=str(Path(sys.argv[1])/f"{width}.png"),full_page=True)
    item("#prev").click()
    need(text("#time")=="93" and text("#difference").startswith("0 /"),"boundary")
    item("#next").click()
    item("[data-pick=reenter]").click()
    checked()
    need(text("#rounds")=="2" and item("#focus").input_value()=="1","next carry")
    need([text(f"#details > :nth-child({n})") for n in (8,9)]==["2","1"],"count")
    for preset in ["period","large","wide"]:
        item("[data-pick="+preset+"]").click()
        checked()
    need(text("#time").replace(",","")=="1"+"0"*100,"wide")
    item("[data-run='4294967296']").click()
    need("Built context" in text("#choice"),"policy build")
    item("[data-run='32768']").click()
    need("Reused context" in text("#choice"),"policy reuse")
    item("#hint").select_option("4")
    item("[data-run='64']").click()
    need("Call 1 · Scalar" in text("#choice"),"policy reset")
    item("#estimator").select_option("revised")
    item("[data-run='64']").click()
    need("minimum query" in text("#choice"),"revised scalar")
    item("[data-run='4294967296']").click()
    need("Call 2 · Built context" in text("#choice"),"revised build")
    item("#width").select_option("4")
    item("#seed").select_option("13")
    item("#step").select_option("3")
    checked()
    need(text("#time")=="22" and text("#difference").startswith("1 /"),"parameters")
    item("#live button").nth(3).click()
    need(item("#focus").input_value()=="3","selection")
    item("#width").select_option("8")
    item("#step").select_option("1")
    need(text("#engine")=="Direct rank","rank")
    item("#seed").select_option("14")
    item("[data-pick=period]").click()
    checked()
    need(text("#rounds").replace(",","")==str(2**32-120),"period")
    item("#target").fill("-1")
    item("#go").click()
    need(item("#error").is_visible() and not item("#result").is_visible(),"invalid target")
    item("#target").fill("0")
    item("#go").click()
    need(item("#prev").is_disabled(),"zero")
    checked()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
    p=b.new_page(offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("request",lambda r:errors.append(r.url) if not r.url.startswith("file:") else None)
    p.goto(Path("Context.html").resolve().as_uri())
    for width in [1280,950,820,680,440,390,320]:
        test(p,width)
    source=Path("Context.html").read_text()
    altered=source.replace("7n*counts.reduce","8n*counts.reduce")
    need(altered!=source,"mutation")
    p=b.new_page(offline=True)
    p.set_content(altered)
    p.locator("[data-pick=large]").click()
    need(p.locator("#error").is_visible() and not p.locator("#result").is_visible(),"damaged cross-check")
    need(not errors,errors)
    b.close()
print("Seven viewport widths passed offline including feedback, periods, edits, controls and arithmetic mismatch")
