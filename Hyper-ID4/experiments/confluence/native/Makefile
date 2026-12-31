CC = gcc
PY = python3 -B
BUILD = ../../../build/confluence/native
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../../../include
SRC = verify.c ../../../include/id4_state.h
.PHONY: prepare check frozen

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256

$(BUILD)/audit: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O1 -g -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all verify.c -o $@

$(BUILD)/release: $(SRC) | $(BUILD)
	$(CC) $(FLAGS) -O3 verify.c -o $@

prepare: frozen $(BUILD)/release $(BUILD)/audit
	$(PY) emit.py >$(BUILD)/records
	$(BUILD)/release <$(BUILD)/records >$(BUILD)/checks.txt
	cat $(BUILD)/checks.txt
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit <$(BUILD)/records >$(BUILD)/sanitized.txt
	cmp $(BUILD)/checks.txt $(BUILD)/sanitized.txt

check: prepare
	cmp checks.txt $(BUILD)/checks.txt
	$(PY) damage.py $(BUILD)
