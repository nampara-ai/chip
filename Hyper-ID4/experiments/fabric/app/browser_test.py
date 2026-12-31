import csv
import datetime
import os
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from server import start


def run(uri, output):
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(executable_path=os.getenv("HYPER_ID4_BROWSER"))
        tab = chrome.new_page(viewport={"width": 1250, "height": 880})
        errors = []
        tab.on("pageerror", lambda error: errors.append(str(error)))
        tab.goto(uri)
        loc = tab.locator
        expect(loc("#status")).to_have_text("Ready")
        expect(loc("#total")).to_have_text("13:00")
        loc("#preset").select_option("quick")
        expect(loc("#total")).to_have_text("00:12")
        expect(loc("#summary")).to_have_text("6 stages · 6 cues · 00:12 total")
        with tab.expect_download() as downloaded:
            loc("#csv").click()
        downloaded.value.save_as(output)
        with output.open() as f:
            data = list(csv.reader(f))
        if len(data) != 9 or data[1] != ["48", "2", "1", "1", "1", "1", "Ready"]:
            raise ValueError(data)
        when = datetime.datetime(2026, 12, 31, 12, tzinfo=datetime.timezone.utc)
        tab.clock.install(time=when)
        tab.reload()
        expect(loc("#total")).to_have_text("00:12")
        tab.clock.pause_at(when+datetime.timedelta(seconds=60))
        loc("#play").click()
        expect(loc("#rounds")).to_be_disabled()
        tab.clock.run_for(2050)
        expect(loc("#phase")).to_have_text("Go")
        expect(loc("#pulse")).to_have_text("Stage + cue")
        loc("#play").click()
        tab.clock.run_for(5100)
        expect(loc("#status")).to_have_text("Paused")
        expect(loc("#elapsed")).to_have_text("00:02")
        loc("#play").click()
        tab.clock.run_for(3010)
        expect(loc("#phase")).to_have_text("Rest")
        loc("#skip").click()
        expect(loc("#lap")).to_have_text("Round 2 / 2")
        loc("#seek").fill("11")
        tab.clock.run_for(1050)
        expect(loc("#status")).to_have_text("Complete")
        expect(loc("#skip")).to_be_disabled()
        loc("#reset").click()
        expect(loc("#elapsed")).to_have_text("00:00")
        tab.clock.resume()
        loc("#add").click()
        tab.get_by_label("Stage 4 name").fill("Cool down")
        tab.get_by_label("Stage 4 duration").fill("00:60")
        expect(loc("#play")).to_be_disabled()
        tab.get_by_label("Stage 4 duration").fill("00:14")
        expect(loc("#total")).to_have_text("00:40")
        tab.reload()
        expect(loc("#total")).to_have_text("00:40")
        expect(tab.get_by_label("Stage 4 name")).to_have_value("Cool down")
        tab.get_by_label("Remove stage 4").click()
        expect(loc("#total")).to_have_text("00:12")
        for width in (1280, 805, 390, 320):
            tab.set_viewport_size({"width": width, "height": 800})
            if tab.evaluate("document.documentElement.scrollWidth > innerWidth"):
                raise ValueError(("overflow", width))
        if errors:
            raise ValueError(errors)
        chrome.close()
    print("split browser playback, tie, CSV, seek, reset, edit, storage, widths passed")


if __name__ == "__main__":
    with start(0) as http, tempfile.TemporaryDirectory() as tmp:
        task = threading.Thread(target=http.serve_forever, daemon=True)
        task.start()
        try:
            run(f"http://127.0.0.1:{http.server_port}/", Path(tmp)/"plan.csv")
        finally:
            http.shutdown()
            task.join()
