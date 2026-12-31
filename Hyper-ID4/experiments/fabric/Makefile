CC = gcc
PY = python3 -B
BASE = -std=c17 -Wall -Wextra -Wpedantic -Werror
TEST = -O1 -g -fno-omit-frame-pointer -fno-sanitize-recover=all
AUDIT = $(TEST) -no-pie -fsanitize=address,undefined
BUILD = ../../build/fabric
CORE = native/engine.c ../hierarchy/runtime.c
SRC = fabric.c $(CORE)
HDR = fabric.h engine.h ../hierarchy/runtime.h ../hierarchy/tree.h ../events/events.c ../events/events.h ../../include/id4_state.h
CPU ?= $(shell $(PY) -c "import os; print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
export ASAN_OPTIONS = detect_leaks=0

.PHONY: frozen test audit verify replay app browser race density-race native-race check

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../hierarchy verify

$(BUILD):
	mkdir -p $@

$(BUILD)/boundary $(BUILD)/boundary-audit: tests/boundary.c $(SRC) $(HDR) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),-O3) $< $(SRC) -o $@

$(BUILD)/native $(BUILD)/native-audit: native/test_engine.c $(CORE) $(HDR) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),-O3) $< $(CORE) -o $@

$(BUILD)/sweep $(BUILD)/sweep-audit: density/sweep.c $(SRC) $(HDR) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),-O3) $< $(SRC) -o $@

$(BUILD)/fabric.so $(BUILD)/fabric-audit.so: $(SRC) $(HDR) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit.so,$@),$(TEST) -fsanitize=undefined,-O3) -shared -fPIC $(SRC) -o $@

test: $(BUILD)/boundary $(BUILD)/native $(BUILD)/sweep $(BUILD)/fabric.so
audit: $(BUILD)/boundary-audit $(BUILD)/native-audit $(BUILD)/sweep-audit $(BUILD)/fabric-audit.so
test: EXT =
audit: EXT = -audit
test audit: frozen
	$(BUILD)/boundary$(EXT) >$(BUILD)/$@-boundary.txt
	cmp tests/boundary.txt $(BUILD)/$@-boundary.txt
	$(BUILD)/native$(EXT) "$$(cat native/SEED)" >$(BUILD)/$@-native.txt
	cmp native/test.txt $(BUILD)/$@-native.txt
	$(BUILD)/sweep$(EXT) --audit >$(BUILD)/$@-audit.csv
	cmp density/audit.csv $(BUILD)/$@-audit.csv
	$(PY) density/verify.py oracle $(BUILD)/sweep$(EXT) >$(BUILD)/$@-oracle.txt
	cmp density/oracle.txt $(BUILD)/$@-oracle.txt
	$(PY) tests/draw.py $(BUILD)/fabric$(EXT).so "$$(cat SEED)" >$(BUILD)/$@-draw.json
	cmp tests/first.json $(BUILD)/$@-draw.json
	cat tests/boundary.txt native/test.txt density/oracle.txt
	$(MAKE) -C app $@

verify: frozen | $(BUILD)
	sha256sum --quiet -c EVIDENCE.sha256
	test "$$(cut -c1-16 SEED)" = "$$(cat native/SEED)"
	$(PY) native/bench.py native/results.json
	$(PY) native/repeats/report.py >$(BUILD)/summary.json
	cmp native/repeats/summary.json $(BUILD)/summary.json
	$(PY) density/verify.py audit density/audit.csv density/oracle.txt
	$(PY) density/verify.py times density/times.csv density/oracle.txt >$(BUILD)/medians.csv
	$(PY) density/plot.py <$(BUILD)/medians.csv >$(BUILD)/density.svg
	cmp density/density.svg $(BUILD)/density.svg

app:
	$(MAKE) -C app all
	$(PY) portable/check.py $(BUILD)/split

browser: app
	$(MAKE) -C app browser
	$(PY) portable/check.py browser

check: verify test audit app
replay: check browser

density-race: frozen $(BUILD)/sweep
	taskset -c $(CPU) $(BUILD)/sweep >$(BUILD)/fresh.csv
	$(PY) density/verify.py times $(BUILD)/fresh.csv density/oracle.txt

native-race: frozen | $(BUILD)
	taskset -c $(CPU) $(PY) native/bench.py >$(BUILD)/fresh.json
	$(PY) native/bench.py $(BUILD)/fresh.json

race: density-race native-race
