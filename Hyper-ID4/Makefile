CC ?= gcc
CFLAGS ?= -std=c17 -O3 -march=native -fopenmp -Wall -Wextra -Wpedantic -Werror
LDLIBS = -lm -fopenmp -ldl
PY = python3 -B
ID4_DIR ?= reference/ID4-3G
export ID4_DIR
export OMP_NUM_THREADS ?= 1

ENGINE = layer1/oracle.c layer2/verifier.c layer3/spacetime_cache.c layer4/jit_compiler.c
SRCS = src/hyper_cpu.c $(ENGINE)
HDRS = include/hyper_id4.h include/id4_state.h layer1/oracle.h layer2/verifier.h layer3/spacetime_cache.h layer4/jit_compiler.h layer4/packed_loop.h layer4/carry.h layer4/linear_exact.h layer4/cascade.h layer4/controller.h layer4/stride.h layer4/stream.h layer4/stream_emit.h layer4/subspace.h layer4/components.h
OBJECTS = $(patsubst %.c,build/%.o,$(ENGINE))
CHECKS = build/check_affine build/check_batch build/test_slices build/test_cache
LIB = build/libhyper_id4.a

.PHONY: all clean test stress anchors bench quick roms orbit every-round codegen compare
.PHONY: lib example sdk-refresh sdk-check sdk-test sdk-full sdk-package sdk-verify
.PHONY: engine-test sdk-fingerprints variable sanitizers

all: build/hyper_cpu build/test_avx512 lib

build:
	mkdir -p build

build/hyper_cpu: $(SRCS) $(HDRS) | build
	$(CC) $(CFLAGS) $(SRCS) -o $@ $(LDLIBS)

build/%.o: %.c $(HDRS)
	mkdir -p $(@D)
	$(CC) $(CFLAGS) -c $< -o $@

lib: $(LIB)

$(LIB): $(OBJECTS)
	$(AR) rcs $@ $^

build/embed: examples/embed.c $(LIB)
	$(CC) $(CFLAGS) -Iinclude $< $(LIB) -o $@ $(LDLIBS)

example: build/embed
	./build/embed

build/test_avx512 build/check_affine build/check_batch build/test_slices build/test_jit build/test_regions build/test_workloads build/test_every_round build/test_orbit build/test_components: build/%: tests/%.c $(LIB)
	$(CC) $(CFLAGS) $< $(LIB) -o $@ $(LDLIBS)

build/test_cache build/test_logic: build/%: tests/%.c $(SRCS) $(HDRS) | build
	$(CC) $(CFLAGS) $< -o $@ $(LDLIBS)

roms:
	$(PY) -m benchmarks.workloads

engine-test: all build/test_jit build/test_regions build/test_workloads build/test_logic
	./build/test_avx512
	./build/test_jit
	./build/test_regions
	./build/test_logic
	./build/test_workloads
	$(PY) -m tests.test_all
	$(PY) -m tests.test_measurements
	$(PY) -m unittest tests.test_counters tests.test_exact

test: sdk-test

stress: engine-test $(CHECKS)
	./build/check_affine
	./build/check_batch
	./build/test_slices
	mkdir -p build/cache-tests
	cd build/cache-tests && ../test_cache
	$(PY) -m tests.stress

every-round: build/test_every_round
	./build/test_every_round

codegen: build/hyper_cpu
	$(PY) -m tests.test_codegen

orbit: build/test_orbit
	./build/test_orbit

anchors: build/hyper_cpu
	$(MAKE) -C "$(ID4_DIR)" build/cpu_mna
	$(PY) -m tests.test_anchors

bench: build/hyper_cpu
	$(PY) -m benchmarks.bench_realtime

quick: build/hyper_cpu
	$(PY) -m benchmarks.bench_realtime --suite quick

variable: build/hyper_cpu
	$(PY) -m benchmarks.bench_realtime --suite variable --output build/variable.jsonl
	$(PY) -m tests.verify_results build/variable.jsonl

compare: build/hyper_cpu
	$(PY) -m benchmarks.compare

sanitizers:
	sh tests/check_compiler.sh
	sh tests/check_portable.sh

sdk-refresh:
	$(PY) -m tools.workbench --refresh
	$(PY) -m tools.atlas --refresh
	$(PY) -m tools.sdk --manifest

sdk-check:
	$(PY) -m tools.workbench
	$(PY) -m tools.atlas
	$(PY) -m tools.check_source
	sha256sum --quiet -c SHA256SUMS

sdk-fingerprints:
	$(PY) -m tests.verify_results
	$(PY) -m benchmarks.compare --verify results/comparison.json
	$(PY) -m benchmarks.compare --verify results/release-comparison.json

sdk-test: sdk-check sdk-fingerprints engine-test example build/test_components
	./build/test_components
	$(PY) -m unittest tests.test_sdk tests.test_catalog tests.test_release tests.test_workbench

sdk-full: sdk-test stress anchors codegen orbit every-round sanitizers

sdk-package: sdk-check | build
	$(PY) -m tools.sdk

sdk-verify: sdk-check
	$(PY) -m tools.sdk --verify

clean:
	rm -rf build reference/ID4-3G/build
