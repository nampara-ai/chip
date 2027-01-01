export OMP_NUM_THREADS=1
BUILD=../../build/mosaic
CPU ?= $(shell python3 -c "import os;print(min(os.sched_getaffinity(0)))")
PIN=taskset -c $(CPU)
CHROME ?= chromium
FLAGS=-std=c++17 -Wall -Wextra -Wpedantic -Werror

.PHONY: all native test audit app browser
all: native
native: $(BUILD)/control
	$(MAKE) -C ../cadence native

$(BUILD):
	mkdir -p $@

$(BUILD)/control: lab/control.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -O3 -march=native $< -o $@

$(BUILD)/sanitized: lab/control.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all $< -o $@

app: native
	node app/server.js

browser: native
	python3 -B app/smoke.py "$(CHROME)"

native: $(BUILD)/orbit
$(BUILD)/orbit: lab/orbit.cpp lab/control.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -O3 -march=native $< -o $@

$(BUILD)/orbit-san: lab/orbit.cpp lab/control.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all $< -o $@

.PHONY: frozen verify test audit draw measure check replay
frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../cadence verify
	cd ../cadence && sha256sum --quiet -c RELEASE.sha256 && sha256sum --quiet -c TRANSFER.sha256 && sha256sum --quiet -c ALIGNED.sha256

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

test: native
	node tests/machine.js
	node tests/proofs.js
	node tests/rates.js
	node tests/horizon.js
	node tests/system.js
	node tests/cycle.js development 32
	node tests/app.js

audit: native $(BUILD)/sanitized $(BUILD)/orbit-san
	ASAN_OPTIONS=detect_leaks=0 node lab/race.js audit "$$(cat evidence/SEED)"

draw: frozen native
	node lab/draw.js "$$(cat evidence/SEED)" 512 >$(BUILD)/blind.json
	node tests/cycle.js "$$(cat evidence/SEED)" 256 >$(BUILD)/cycles.json

measure: frozen native
	$(PIN) node lab/race.js run "$$(cat evidence/SEED)" >$(BUILD)/race.json

check: draw
	cmp evidence/blind.json $(BUILD)/blind.json
	cmp evidence/cycles.json $(BUILD)/cycles.json
	node lab/race.js check "$$(cat evidence/SEED)" evidence/race.json
	python3 -B lab/review.py evidence/race.json

replay: verify test audit check
