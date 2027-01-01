export OMP_NUM_THREADS = 1
CPU ?= $(shell python3 -B -c "import os;print(min(os.sched_getaffinity(0)))")
.PHONY: frozen verify dev tests replay full race development-lab development-bench development-native live-lab live-bench live-native

frozen:
	sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../relay verify

verify: frozen
	sha256sum --quiet -c EVIDENCE.sha256

tests:
	node tests/machines.js
	node tests/boundaries.js
	node tests/scale.js
	node tests/faults.js

development-lab development-bench development-native:
	$(MAKE) -C $(@:development-%=%) dev
	if test "$@" = development-lab; then node lab/scramble.js "$$(printf %064d 0)" >../../build/prism/lab/scramble-dev.json; fi

dev: tests development-lab development-bench development-native

live-lab live-bench live-native: verify
	$(MAKE) -C $(@:live-%=%) check
	if test "$@" = live-lab; then node lab/scramble.js "$$(cat lab/SEED)" >../../build/prism/lab/scramble.json && cmp lab/scramble.json ../../build/prism/lab/scramble.json; fi

replay: verify tests live-lab live-bench live-native

full: replay
	$(MAKE) -C ../relay -f Makefile -f tests/Unroll.mk full

race: frozen
	$(MAKE) -C bench race CPU=$(CPU)
