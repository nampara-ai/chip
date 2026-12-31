PY = python3 -B
NODE = node
BUILD = ../../../build/weighted/app
APP = Weighted.html

.PHONY: check bundle verify test browser

check: test browser

bundle:
	$(PY) build.py $(APP)

verify:
	mkdir -p $(BUILD)
	$(PY) build.py $(BUILD)/$(APP)
	cmp $(BUILD)/$(APP) $(APP)

test: verify
	$(NODE) test.js

browser: verify
	$(PY) browser.py $(APP) $(BUILD)
