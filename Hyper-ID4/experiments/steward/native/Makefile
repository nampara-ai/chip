CC = gcc
PY = python3 -B
BUILD = ../../../build/steward/native
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../../../include
SRC = verify.c ../../../include/id4_state.h
.PHONY: prepare check frozen dev tests

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

$(BUILD)/audit: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all verify.c -o $@

$(BUILD)/release: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O3 verify.c -o $@

tests: opcodes $(BUILD)/release $(BUILD)/audit
	$(BUILD)/release <$(BUILD)/records >$(BUILD)/checks.txt
	cat $(BUILD)/checks.txt
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit <$(BUILD)/records >$(BUILD)/sanitized.txt
	cmp $(BUILD)/checks.txt $(BUILD)/sanitized.txt
	$(PY) damage.py $(BUILD)

dev: | $(BUILD)
	$(PY) emit.py dev >$(BUILD)/records
	$(MAKE) tests

prepare: frozen | $(BUILD)
	$(PY) emit.py >$(BUILD)/records
	$(MAKE) tests

check: prepare
	cmp checks.txt $(BUILD)/checks.txt

.PHONY: opcodes

$(BUILD)/reference: opcodes.c ../../../include/id4_state.h | $(BUILD)
	$(CC) $(FLAGS) -O3 opcodes.c -o $@

$(BUILD)/checked: opcodes.c ../../../include/id4_state.h | $(BUILD)
	$(CC) $(FLAGS) -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all opcodes.c -o $@

opcodes: $(BUILD)/reference $(BUILD)/checked
	$(BUILD)/reference >$(BUILD)/steps
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/checked >$(BUILD)/checked-steps
	cmp $(BUILD)/steps $(BUILD)/checked-steps
	node opcodes.js <$(BUILD)/steps
