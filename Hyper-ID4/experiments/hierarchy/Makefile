CC = gcc
BASE = -std=c17 -Wall -Wextra -Wpedantic -Werror
OPT = -O3
AUDIT = -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all
PY = python3 -B
BUILD = ../../build/hierarchy
SRC = runtime.c runtime.h ../events/events.c ../events/events.h ../../include/id4_state.h ../../layer4/packed_loop.h ../../layer4/linear_exact.h
CPU ?= $(shell $(PY) -c "import os; print(min(os.sched_getaffinity(0)))")
export OMP_NUM_THREADS = 1
export ASAN_OPTIONS = detect_leaks=0

.PHONY: frozen test audit check verify replay blind race
frozen:
	cd ../.. && sha256sum --quiet -c experiments/hierarchy/FROZEN.sha256

$(BUILD):
	mkdir -p $@

$(BUILD)/runtime $(BUILD)/runtime-audit: test_runtime.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< -o $@

$(BUILD)/tree $(BUILD)/tree-audit: test_tree.c tree.c tree.h $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< tree.c runtime.c -o $@

$(BUILD)/far $(BUILD)/far-audit: far.c $(SRC) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< runtime.c -o $@

test: $(BUILD)/runtime $(BUILD)/tree $(BUILD)/far
audit: $(BUILD)/runtime-audit $(BUILD)/tree-audit $(BUILD)/far-audit
test: SUFFIX =
audit: SUFFIX = -audit
test audit: frozen
	$(BUILD)/runtime$(SUFFIX) > $(BUILD)/$@-runtime.txt
	$(BUILD)/tree$(SUFFIX) > $(BUILD)/$@-tree.txt
	$(PY) far.py $(BUILD)/far$(SUFFIX) > $(BUILD)/$@-far.jsonl
	cat $(BUILD)/$@-runtime.txt $(BUILD)/$@-tree.txt
	for f in runtime.txt tree.txt far.jsonl; do cmp results/$$f $(BUILD)/$@-$$f || exit 1; done

check: test audit verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256
	$(PY) bench/race.py bench/results.json
	cmp blind/results/release.jsonl blind/results/audit.jsonl

blind: frozen | $(BUILD)
	dir=$$(mktemp -d $(BUILD)/draw.XXXXXXXX) && $(PY) blind/campaign.py "$$(cat blind/SEED)" "$$dir/replay" && diff -r blind/results "$$dir/replay"

race: frozen | $(BUILD)
	taskset -c $(CPU) $(PY) bench/race.py >$(BUILD)/race.json
	$(PY) bench/race.py $(BUILD)/race.json

replay: check blind

.PHONY: mapped network world-race
MAPPER = partition/map.h partition/map.c tree.c tree.h $(SRC)

$(BUILD)/world $(BUILD)/world-audit: partition/world.c $(MAPPER) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< partition/map.c tree.c runtime.c -o $@

$(BUILD)/map $(BUILD)/map-audit: partition/test_map.c $(MAPPER) | $(BUILD)
	$(CC) $(BASE) $(if $(filter %-audit,$@),$(AUDIT),$(OPT)) $< partition/map.c tree.c runtime.c -o $@

mapped: frozen $(BUILD)/world $(BUILD)/world-audit $(BUILD)/map $(BUILD)/map-audit
	sha256sum --quiet -c partition/FROZEN.sha256
	for ext in '' -audit; do $(BUILD)/world$$ext >$(BUILD)/world$$ext.txt && cmp partition/world.txt $(BUILD)/world$$ext.txt && $(BUILD)/map$$ext "$$(cat partition/SEED)" >$(BUILD)/map$$ext.txt && cmp partition/map.txt $(BUILD)/map$$ext.txt || exit 1; done
	cat partition/world.txt partition/map.txt
	$(PY) partition/report.py partition/times.csv

network: frozen | $(BUILD)
	$(PY) network/check.py > $(BUILD)/network.json
	cmp network/results.json $(BUILD)/network.json

world-race: frozen $(BUILD)/world
	sha256sum --quiet -c partition/FROZEN.sha256
	taskset -c $(CPU) $(BUILD)/world --time >$(BUILD)/world.csv
	$(PY) partition/report.py $(BUILD)/world.csv

replay: mapped network
