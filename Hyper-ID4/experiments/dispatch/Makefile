CC = gcc
PY = python3 -B
NODE = node
BUILD = ../../build/dispatch
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror
AUDIT = -O1 -g -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer
SRC = tests/rail.c native/dispatch.c ../fabric/fabric.c ../fabric/native/engine.c ../hierarchy/runtime.c
HDR = native/dispatch.h ../fabric/engine.h ../fabric/fabric.h ../hierarchy/tree.h ../hierarchy/runtime.h ../events/events.c ../events/events.h ../../include/id4_state.h
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
export ASAN_OPTIONS = detect_leaks=0

.PHONY: check frozen verify test audit browser replay bundle race lab

check: verify test audit
replay: check browser

$(BUILD):
	mkdir -p $@

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C native frozen

bundle:
	$(PY) build.py Dispatch.html

verify: frozen | $(BUILD)
	sha256sum --quiet -c EVIDENCE.sha256
	$(MAKE) -C ../fabric verify
	$(MAKE) -C native verify
	$(PY) build.py $(BUILD)/Dispatch.html
	cmp Dispatch.html $(BUILD)/Dispatch.html
	$(NODE) tests/race.js tests/times.json >$(BUILD)/medians.json
	cmp tests/medians.json $(BUILD)/medians.json
	$(NODE) tests/controls.js tests/SEED tests/controls.json >$(BUILD)/controls-summary.json
	cmp tests/summary.json $(BUILD)/controls-summary.json

$(BUILD)/rail $(BUILD)/rail-audit: $(SRC) $(HDR) | $(BUILD)
	$(CC) $(FLAGS) $(if $(filter %-audit,$@),$(AUDIT),-O3) $(SRC) -o $@

$(BUILD)/fixtures.txt: tests/yard.js web/model.js web/compiler.js | $(BUILD)
	$(NODE) tests/yard.js fixtures $@.tmp
	mv $@.tmp $@

lab: frozen | $(BUILD)
	$(PY) lab/campaign.py "$$(cat lab/SEED)" >$(BUILD)/draw.json
	cmp lab/results.json $(BUILD)/draw.json
	$(PY) lab/isa.py >$(BUILD)/isa.txt
	cmp lab/isa.txt $(BUILD)/isa.txt
	$(PY) tests/mutate.py >$(BUILD)/mutations.txt
	cmp tests/mutations.txt $(BUILD)/mutations.txt
	cat $(BUILD)/isa.txt $(BUILD)/mutations.txt

test: frozen lab $(BUILD)/rail $(BUILD)/fixtures.txt
	$(MAKE) -C native test
	$(NODE) tests/yard.js >$(BUILD)/yard.json
	cmp tests/yard.json $(BUILD)/yard.json
	$(BUILD)/rail <$(BUILD)/fixtures.txt >$(BUILD)/rail-release.txt
	cmp tests/rail.txt $(BUILD)/rail-release.txt
	cat $(BUILD)/rail-release.txt

audit: frozen $(BUILD)/rail-audit $(BUILD)/fixtures.txt
	$(MAKE) -C native audit
	$(BUILD)/rail-audit <$(BUILD)/fixtures.txt >$(BUILD)/rail-audit.txt
	cmp tests/rail.txt $(BUILD)/rail-audit.txt

browser:
	$(PY) web/test_ui.py
	$(PY) web/test_ui.py Dispatch.html

race: frozen | $(BUILD)
	taskset -c $(CPU) $(NODE) tests/race.js >$(BUILD)/fresh.json
	$(NODE) tests/race.js $(BUILD)/fresh.json >$(BUILD)/fresh-medians.json
	cat $(BUILD)/fresh-medians.json
	taskset -c $(CPU) $(NODE) tests/controls.js tests/SEED >$(BUILD)/controls-fresh.json
	$(NODE) tests/controls.js tests/SEED $(BUILD)/controls-fresh.json
	$(MAKE) -C native race CPU=$(CPU)
