CC = gcc
PY = python3 -B
BUILD = ../../../build/cascade/native
CPU ?= 2
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror
SRC = test.c cascade.c
HDR = cascade.h ../../../include/id4_state.h
AUDIT = -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all
export ASAN_OPTIONS = detect_leaks=0
export OMP_NUM_THREADS = 1

.PHONY: check test audit verify race
check: verify test audit

$(BUILD):
	mkdir -p $@

$(BUILD)/images: emit.js ../web/cascade.js ../../weighted/nonlinear/cases.js ../../weighted/nonlinear/oracle.js ../../dispatch/web/compiler.js | $(BUILD)
	node emit.js >$@.tmp
	mv $@.tmp $@

$(BUILD)/test $(BUILD)/audit: $(SRC) $(HDR) | $(BUILD)
	$(CC) $(FLAGS) $(if $(filter %/audit,$@),$(AUDIT),-O3) $(SRC) -o $@

test audit: %: $(BUILD)/% $(BUILD)/images
	$(BUILD)/$@ <$(BUILD)/images >$(BUILD)/$@.txt
	cmp checks.txt $(BUILD)/$@.txt
	cat $(BUILD)/$@.txt

verify: $(BUILD)/images
	$(PY) verify.py samples.csv deploy.json >$(BUILD)/summary.json
	cmp summary.json $(BUILD)/summary.json
	$(PY) verify.py repeat/samples.csv repeat/deploy.json >$(BUILD)/repeat.json
	cmp repeat/summary.json $(BUILD)/repeat.json
	$(PY) periods.py $(BUILD)/images >$(BUILD)/periods.json
	cmp periods.json $(BUILD)/periods.json

race: $(BUILD)/test $(BUILD)/images
	taskset -c $(CPU) $(BUILD)/test time <$(BUILD)/images >$(BUILD)/samples.csv
	taskset -c $(CPU) $(PY) deploy.py $(BUILD)/test >$(BUILD)/deploy.json
	$(PY) verify.py $(BUILD)/samples.csv $(BUILD)/deploy.json >$(BUILD)/fresh.json
