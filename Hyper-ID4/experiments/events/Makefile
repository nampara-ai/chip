CC = gcc
BASE = -std=c17 -Wall -Wextra -Wpedantic -Werror
OPT = -O3
AUDIT = -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all
PY = python3 -B
BUILD = ../../build/events
SRC = events.c events.h ../../include/id4_state.h ../../layer4/packed_loop.h ../../layer4/linear_exact.h
CPU ?= 0
export OMP_NUM_THREADS = 1
export ASAN_OPTIONS = detect_leaks=0

.PHONY: check frozen test audit blind replay demo race verify

check: frozen test audit verify

frozen:
	cd ../.. && sha256sum --quiet -c experiments/events/FROZEN.sha256

$(BUILD):
	mkdir -p $@

$(BUILD)/test $(BUILD)/test-audit: test_events.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< -o $@

$(BUILD)/structural $(BUILD)/structural-audit: structural.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),-O2) $< -o $@

$(BUILD)/group $(BUILD)/group-audit: test_group.c group.c group.h $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< group.c events.c -o $@

$(BUILD)/distant $(BUILD)/distant-audit: distant.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< events.c -o $@

test: $(BUILD)/watch $(BUILD)/test $(BUILD)/group $(BUILD)/distant $(BUILD)/structural
audit: $(BUILD)/watch-audit $(BUILD)/test-audit $(BUILD)/group-audit $(BUILD)/distant-audit $(BUILD)/structural-audit
audit: SUFFIX = -audit
test audit:
	$(PY) test_watch.py $(BUILD)/watch$(SUFFIX)
	$(BUILD)/test$(SUFFIX)
	$(BUILD)/structural$(SUFFIX)
	$(BUILD)/group$(SUFFIX)
	$(PY) distant.py --binary $(BUILD)/distant$(SUFFIX) > $(BUILD)/$@-distant.jsonl
	$(PY) mixed.py $(BUILD)/distant$(SUFFIX) > $(BUILD)/$@-mixed.jsonl
	cmp results/distant.jsonl $(BUILD)/$@-distant.jsonl
	cmp results/mixed.jsonl $(BUILD)/$@-mixed.jsonl

verify:
	sha256sum --quiet -c EVIDENCE.sha256
	$(PY) paired.py results/registers.json
	$(PY) timing.py results/timing.json
	$(PY) paired.py results/paired.json
	cmp blind/results/release.jsonl blind/results/audit.jsonl

blind: frozen | $(BUILD)
	dir=$$(mktemp -d $(BUILD)/draw.XXXXXXXX) && $(PY) blind/campaign.py "$$(cat blind/SEED)" "$$dir/replay" && diff -r blind/results "$$dir/replay"

replay: check blind

demo: $(BUILD)/group
	$(BUILD)/group --demo

race: frozen | $(BUILD)
	taskset -c $(CPU) $(PY) timing.py >$(BUILD)/timing.json
	$(PY) timing.py $(BUILD)/timing.json

.PHONY: watch paired
watch: $(BUILD)/watch

$(BUILD)/watch $(BUILD)/watch-audit: watch.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< events.c -o $@

paired: frozen | $(BUILD)
	taskset -c $(CPU) $(PY) paired.py >$(BUILD)/paired.json
	$(PY) paired.py $(BUILD)/paired.json

.PHONY: registers
registers: frozen | $(BUILD)
	EVENT_BACKEND=registers taskset -c $(CPU) $(PY) paired.py >$(BUILD)/registers.json
	$(PY) paired.py $(BUILD)/registers.json
