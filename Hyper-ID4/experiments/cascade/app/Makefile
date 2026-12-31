BUILD = ../../../build/cascade/app
PY = python3 -B
NODE = node
.PHONY: check verify browser bundle test

bundle:
	$(NODE) build.js Cascade.html

verify:
	mkdir -p $(BUILD)
	$(NODE) build.js $(BUILD)/Cascade.html
	cmp Cascade.html $(BUILD)/Cascade.html

test: verify
	$(NODE) reference-test.js

browser: verify
	$(PY) browser.py $(BUILD)

check: test browser
