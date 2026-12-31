CC = gcc
PY = python3 -B
BUILD = ../../../build/quotient/native
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../../../include
SRC = check.c ../../../include/id4_state.h
.PHONY: check prepare

$(BUILD):
	mkdir -p $@

$(BUILD)/audit: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all check.c -o $@

$(BUILD)/release: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O3 check.c -o $@

prepare: $(BUILD)/release $(BUILD)/audit
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(PY) inputs.py >$(BUILD)/images.json
	node emit.js <$(BUILD)/images.json >$(BUILD)/records 2>$(BUILD)/input.txt || { tail -c 1500 $(BUILD)/input.txt; exit 1; }
	$(BUILD)/release <$(BUILD)/records >$(BUILD)/checks.txt
	cat $(BUILD)/input.txt $(BUILD)/checks.txt
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit <$(BUILD)/records >$(BUILD)/sanitized.txt
	cmp $(BUILD)/checks.txt $(BUILD)/sanitized.txt

check: prepare
	cmp input.txt $(BUILD)/input.txt
	cmp checks.txt $(BUILD)/checks.txt
	$(PY) damage.py $(BUILD)
