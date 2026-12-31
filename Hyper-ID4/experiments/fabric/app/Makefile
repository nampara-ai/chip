CC = gcc
BASE = -std=c17 -Wall -Wextra -Wpedantic -Werror
SRC = split.c ../fabric.c ../native/engine.c ../../hierarchy/runtime.c
HEADERS = ../fabric.h ../engine.h ../../hierarchy/runtime.h ../../hierarchy/tree.h ../../events/events.h ../../../include/id4_state.h
OUT = ../../../build/fabric
PY = python3 -B
PORT ?= 8077

.PHONY: all run test browser audit

all: $(OUT)/split

$(OUT):
	mkdir -p $@

$(OUT)/split: $(SRC) $(HEADERS) | $(OUT)
	$(CC) $(BASE) -O3 $(SRC) -o $@

$(OUT)/split-audit: $(SRC) $(HEADERS) | $(OUT)
	$(CC) $(BASE) -O1 -g -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all $(SRC) -o $@

run: all
	$(PY) server.py $(PORT)

test: all
	$(PY) test_split.py $(OUT)/split

audit: $(OUT)/split-audit
	ASAN_OPTIONS=detect_leaks=0 $(PY) test_split.py $(OUT)/split-audit

browser: all
	$(PY) browser_test.py
