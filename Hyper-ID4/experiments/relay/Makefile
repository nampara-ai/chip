CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
BUILD = ../../build/relay
PY = python3 -B
FLAGS = -std=c17 -Wall -Wextra -Wpedantic -Werror -I../../include
export OMP_NUM_THREADS = 1
.PHONY: frozen verify replay tests measurements validate driver race

$(BUILD):
	mkdir -p $@

frozen: | $(BUILD)
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../steward verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

driver: | $(BUILD)
	$(PY) tests/episodes.py >$(BUILD)/episodes.js
	$(PY) ../steward/bench/panel.py >$(BUILD)/sequence.json

tests: | $(BUILD)
	node tests/method.js >$(BUILD)/switches.json
	cmp $(BUILD)/switches.json tests/switches.json
	$(PY) tests/recheck.py >$(BUILD)/answers
	gcc $(FLAGS) -O3 ../steward/native/verify.c -o $(BUILD)/release
	gcc $(FLAGS) -O1 -g -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all ../steward/native/verify.c -o $(BUILD)/audit
	$(BUILD)/release <$(BUILD)/answers >$(BUILD)/checks.txt
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/audit <$(BUILD)/answers >$(BUILD)/sanitized.txt
	cmp $(BUILD)/checks.txt $(BUILD)/sanitized.txt
	cmp $(BUILD)/checks.txt ../steward/native/checks.txt
	cat $(BUILD)/checks.txt $(BUILD)/switches.json

race: frozen driver
	$(MAKE) -C bench race CPU=$(CPU)
	taskset -c $(CPU) node $(BUILD)/episodes.js measure $(BUILD)/sequence.json >$(BUILD)/episodes.json
	node $(BUILD)/episodes.js verify $(BUILD)/sequence.json $(BUILD)/episodes.json >$(BUILD)/episode-score.json

validate: driver
	$(MAKE) -C bench check
	node $(BUILD)/episodes.js verify $(BUILD)/sequence.json bench/episodes.json >$(BUILD)/episode-check.json
	cmp $(BUILD)/episode-check.json bench/episode-score.json

replay: verify tests validate
