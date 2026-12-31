PY = python3 -B
NODE = node
BUILD = ../../../build/projection/app
APP = Projection.html

.PHONY: check bundle verify test browser

check: test browser

bundle:
	$(PY) build.py $(APP)

verify:
	mkdir -p $(BUILD)
	$(PY) build.py $(BUILD)/$(APP)
	cmp $(BUILD)/$(APP) $(APP)

test: verify
	$(NODE) test.js $(APP)

browser: verify
	$(PY) ../../dispatch/web/test_ui.py $(APP)
	$(PY) browser.py $(APP)
