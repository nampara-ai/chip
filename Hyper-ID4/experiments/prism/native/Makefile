CC = gcc
PY = python3 -B
BASE = ../../steward/native
BUILD = ../../../build/prism/native
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../../../include
SAN = -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all
SRC = $(BASE)/verify.c ../../../include/id4_state.h
.PHONY: prepare check frozen dev tests binaries opcodes

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

$(BUILD)/release: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O3 $< -o $@

$(BUILD)/audit: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) $(SAN) $< -o $@

$(BUILD)/release-probe: probe.c $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O3 $< -o $@

$(BUILD)/audit-probe: probe.c $(SRC) | $(BUILD)
	$(CC) $(FLAGS) $(SAN) $< -o $@

binaries: $(BUILD)/release $(BUILD)/audit $(BUILD)/release-probe $(BUILD)/audit-probe

$(BUILD)/release-opcodes: opcodes.c ../../../include/id4_state.h | $(BUILD)
	$(CC) $(FLAGS) -O3 $< -o $@

$(BUILD)/audit-opcodes: opcodes.c ../../../include/id4_state.h | $(BUILD)
	$(CC) $(FLAGS) $(SAN) $< -o $@

opcodes: $(BUILD)/release-opcodes $(BUILD)/audit-opcodes
	node opcodes.js >$(BUILD)/bytes
	$(BUILD)/release-opcodes <$(BUILD)/bytes >$(BUILD)/opcode-counts
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit-opcodes <$(BUILD)/bytes >$(BUILD)/audit-counts
	cmp $(BUILD)/opcode-counts $(BUILD)/audit-counts
	cat $(BUILD)/opcode-counts

tests: binaries opcodes
	$(BUILD)/release <$(BUILD)/records >$(BUILD)/totals
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit <$(BUILD)/records >$(BUILD)/sanitized
	node probe.js $(BUILD)/cases >$(BUILD)/probe-rows
	$(BUILD)/release-probe <$(BUILD)/probe-rows >>$(BUILD)/totals
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit-probe <$(BUILD)/probe-rows >>$(BUILD)/sanitized
	cmp $(BUILD)/totals $(BUILD)/sanitized
	$(PY) $(BASE)/damage.py $(BUILD) >$(BUILD)/corrupt
	$(PY) faults.py $(BUILD) >>$(BUILD)/corrupt
	cat $(BUILD)/totals $(BUILD)/corrupt $(BUILD)/opcode-counts >$(BUILD)/checks.txt
	cat $(BUILD)/checks.txt

dev: | $(BUILD)
	$(PY) export.py dev $(BUILD)
	$(MAKE) tests

prepare: frozen | $(BUILD)
	$(PY) export.py record $(BUILD)
	$(MAKE) tests

check: prepare
	cmp checks.txt $(BUILD)/checks.txt
