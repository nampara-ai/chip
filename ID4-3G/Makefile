CC ?= cc
CFLAGS ?= -O3
BASE = -std=c17 -ffp-contract=off
PY ?= python3 -B
ZIG ?= zig
STRICT = $(BASE) $(CFLAGS) -Wall -Wextra -Wpedantic -Werror
ID4 = cpu_mna.c cpu_bus.h wire_proto.h circuits/id4.h src/args.h src/nodal.h src/locked.h device/ideal.h
BINS = feeder transistor locked fanout cpu_feeder cpu_mna

.PHONY: all clean test id4 id4-test id4-full id4-refine id4-parallel id4-web id4-browser sdk-math sdk-replay sdk-circuits sdk-test sdk-full sdk-package sdk-refresh sdk-check sdk-fingerprints

all: id4

build:
	mkdir -p build

id4: $(addprefix build/,$(BINS))

$(addprefix build/,$(BINS)): build/%: %.c $(ID4) | build
	$(CC) $(STRICT) $< -lm -o $@

build/nodal build/refine: build/%: tests/%.c $(ID4) | build
	$(CC) $(STRICT) $< -lm -o $@

build/cpu_parallel: $(ID4) | build
	$(CC) $(STRICT) -fopenmp $< -lm -o $@

id4-test: id4 build/nodal
	build/nodal
	$(PY) -m tests.wire
	$(PY) -m tests.locked
	$(PY) -m tests.fanout
	$(PY) -m verify.id4
	$(PY) -m tests.switch_id4
	$(PY) -m tests.id4

id4-full: id4
	$(PY) -m tests.id4 --full

id4-refine: build/refine
	$(PY) -m tests.refine

id4-parallel: id4 build/cpu_parallel
	$(PY) -m tests.id4_parallel

build/id4.wasm: web/id4.c $(ID4) | build
	$(ZIG) cc -target wasm32-wasi $(STRICT) -mexec-model=reactor $< -lm -Wl,--strip-all -o $@

id4-web: build/id4.wasm
	$(PY) -m tools.id4_web

id4-browser: id4
	$(PY) -m tests.id4_web

sdk-refresh:
	$(PY) -m tools.atlas --refresh

sdk-check:
	$(PY) -m tools.atlas

sdk-math: sdk-check
	$(PY) -m blocks.ideal
	$(PY) -m ledger proof
	$(PY) -m unittest ledger.sdk_test

sdk-replay:
	$(PY) -m ledger.compat

sdk-fingerprints: sdk-check
	$(PY) -m ledger.compat --fingerprints

sdk-circuits:
	$(PY) -m ledger test

sdk-test: sdk-math sdk-replay sdk-circuits id4-test

test: sdk-test

sdk-full: sdk-test id4-refine id4-full

sdk-package: | build
	$(PY) -m tools.sdk

clean:
	rm -rf build
