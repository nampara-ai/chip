CC = gcc
NODE = node
PY = python3 -B
BUILD = ../../../build/projection/native
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror
OPT = -O3
AUDIT = -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all
SRC = test.c bridge.c ../../dispatch/native/dispatch.c ../../fabric/fabric.c ../../fabric/native/engine.c ../../hierarchy/runtime.c
HDR = bridge.h projection.h ../../dispatch/native/dispatch.h ../../fabric/fabric.h ../../fabric/engine.h ../../hierarchy/runtime.h ../../hierarchy/tree.h ../../events/events.c ../../events/events.h ../../../include/id4_state.h
CPU ?= $(shell $(PY) -c "import os;print(min(os.sched_getaffinity(0)))")
export ASAN_OPTIONS = detect_leaks=0
export OMP_NUM_THREADS = 1

.PHONY: test audit verify race

$(BUILD):
	mkdir -p $@

$(BUILD)/images.inc: images.js export.js ../web/projection.js ../../dispatch/web/model.js | $(BUILD)
	$(NODE) images.js >$@.tmp
	mv $@.tmp $@

$(BUILD)/test $(BUILD)/audit: $(SRC) $(HDR) $(BUILD)/images.inc
	$(CC) $(FLAGS) $(if $(filter %/audit,$@),$(AUDIT),$(OPT)) -I. -I$(BUILD) $(SRC) -o $@

test audit: %: $(BUILD)/%
	$(BUILD)/$@ >$(BUILD)/$@.txt
	cmp checks.txt $(BUILD)/$@.txt
	cat $(BUILD)/$@.txt

verify: | $(BUILD)
	$(PY) verify.py samples.csv >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json

race: $(BUILD)/test
	taskset -c $(CPU) $(BUILD)/test race >$(BUILD)/samples.csv
	$(PY) verify.py $(BUILD)/samples.csv >$(BUILD)/fresh.json
	cat $(BUILD)/fresh.json

.PHONY: inspect deployment
inspect: $(BUILD)/images.inc
	$(CC) $(FLAGS) $(OPT) -I. -I$(BUILD) inspect.c $(filter-out test.c,$(SRC)) -o $(BUILD)/inspect
	taskset -c $(CPU) $(BUILD)/inspect > $(BUILD)/inspection.csv
	cut -d, -f1-10 $(BUILD)/inspection.csv >$(BUILD)/charges.txt
	cut -d, -f1-10 inspection.csv | cmp - $(BUILD)/charges.txt

deployment:
	taskset -c $(CPU) $(PY) deploy.py >$(BUILD)/charge.json
