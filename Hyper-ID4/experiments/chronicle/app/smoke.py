from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import sys

def scenario(browser,url,width,height):
    tab=browser.new_page(viewport={"width":width,"height":height})
    errors=[]
    tab.on("pageerror",lambda e:errors.append(str(e)))
    tab.goto(url)
    def click(key):
        tab.click("#"+key)
    def label(key):
        return tab.inner_text("#"+key)
    def verify():
        click("verify")
        assert "Matched" in label("proof"),label("proof")
    assert tab.evaluate("document.documentElement.scrollWidth")<=width
    click("seek")
    assert label("time")=="3,719"
    click("previous")
    click("fork")
    click("gate0")
    tab.click('[data-jump="360000"]')
    verify()
    rows=label("comparisons").splitlines()
    assert rows==["Original\t4,040\t12\t796","Fork 1\t2,848\t0\t0"],rows
    tab.select_option("#branch","0")
    verify()
    before=label("time")
    click("play")
    tab.wait_for_function("before=>document.querySelector('#time').textContent!==before",arg=before)
    click("play")
    tab.click('[data-jump="1000000000000"]')
    assert "repeated cell ticks" in label("proof")
    verify()
    click("reset")
    click("gate3")
    assert label("branch").count("Fork")==2
    tab.fill("#tick","1200000000000000000000")
    tab.press("#tick","Enter")
    assert label("time")=="1,200,000,000,000,000,000,000"
    verify()
    assert not errors,errors
    tab.close()
    return {"width":width,"height":height,"branches":rows}

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=sys.argv[2] if len(sys.argv)>2 else None)
    url=Path(sys.argv[1]).resolve().as_uri()
    results=[scenario(browser,url,w,h) for w,h in [(1360,1000),(390,980)]]
    print(json.dumps({"browser":browser.version,"cases":results}))
    browser.close()
