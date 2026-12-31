from pathlib import Path
import json
import os
import sys
from playwright.sync_api import sync_playwright

def check(test,detail):
    if not test:
        raise ValueError(detail)

def number(p,key):
    return int(p.locator("#"+key).inner_text().replace(",",""))

def verify(p):
    check(p.locator("#error").is_hidden(),p.locator("#error").inner_text())
    check("passed" in p.locator("#checked").inner_text(),"cross-check")
    check(p.locator(".row").count()==16,"stage count")
    check(p.locator(".squares i").count()==256,"local transitions")
    check(p.evaluate("document.documentElement.scrollWidth<=innerWidth"),"page width")

def run(b,folder):
    p=b.new_page(viewport={"width":1320,"height":980})
    faults=[]
    p.on("pageerror",lambda err:faults.append(str(err)))
    p.on("request",lambda req:faults.append(req.url) if not req.url.startswith("file:") else None)
    p.context.set_offline(True)
    p.goto(Path("Cascade.html").resolve().as_uri())
    records=json.loads(Path("../tests/wide.json").read_bytes())["records"]
    verify(p)
    check(p.locator("#program").input_value()=="4","unresolved profile")
    p.screenshot(path=folder/"desktop.png",full_page=True)
    for rec in records:
        p.select_option("#program",str(rec["index"]))
        for j,key in [(48,"deadline"),(40,"exact"),(100,"example")]:
            p.click(f'[data-t="{j}"]')
            verify(p)
            q=rec[key]
            check(number(p,"elapsed")==int(q["elapsed"]),"elapsed")
            check(number(p,"rounds")==int(q["work"]["rounds"]),"rounds")
            check(number(p,"probes")==q["work"]["probes"],"cost probes")
            text=p.locator(".bar").all_inner_texts()
            check([int(x.replace(",","")) for x in text]==list(map(int,q["counts"])),"wire count")
        p.click('[data-t="64"]')
        verify(p)
        check(number(p,"elapsed")==int(rec["orbit"]["clocks"]),"period")
        p.fill("#ram","0011223344556677")
        p.click(".primary")
        verify(p)
        p.select_option("#watch","15")
        verify(p)
        check("Paused" in p.locator("#status").text_content(),"first event")
        check(int(p.locator(".bar").last.inner_text())==1,"first publication count")
        p.select_option("#watch","")
    p.click("#reset")
    p.click('[data-t="24"]')
    check(number(p,"elapsed")==127764965,"old limit")
    p.click("#reset")
    p.click("#prev")
    check(number(p,"elapsed")==2**48-1,"previous clock")
    p.click("#next")
    check(number(p,"elapsed")==2**48,"next clock")
    p.fill("#target","0")
    p.click(".primary")
    verify(p)
    check(number(p,"rounds")==0,"zero budget")
    for elt,bad in [("target","-1"),("target","9"*129),("ram","J")]:
        p.click("#reset")
        p.fill("#"+elt,bad)
        p.click(".primary")
        check(p.locator("#error").is_visible() and p.locator("#result").is_hidden(),"invalid")
    for width in (320,390,600,700,960,1080,1440):
        p.set_viewport_size({"width":width,"height":860})
        p.click("#reset")
        verify(p)
        if width==390:
            p.screenshot(path=folder/"mobile.png",full_page=True)
        p.click('[data-t="100"]')
        verify(p)
        p.locator(".row").last.click()
        check("Stage 16" in p.locator("#detail").inner_text(),"inspector")
        p.click("summary")
        verify(p)
        p.click("summary")
    p.click("#reset")
    p.evaluate("Reference.query=()=>({states:[{}]})")
    p.click(".primary")
    check(p.locator("#result").is_hidden() and "disagree" in p.locator("#error").inner_text(),"error path")
    check(not faults,faults)
    print("Offline Cascade passed six ROMs, 256-row maps, both budgets, edited RAM, first publication, seven widths and damaged reference")

output=Path(sys.argv[1])
output.mkdir(parents=True,exist_ok=True)
with sync_playwright() as m:
    browser=m.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
    run(browser,output)
    browser.close()
