STRATA_OUT=../../build/strata
STRATA_FLAGS=-std=c++17 -Wall -Wextra -Wpedantic -Werror -I../../build/cadence
STRATA_SOURCES=native/calendar.hpp ../../build/cadence/verified.h Native.mk

.PHONY: engine engine-test engine-audit

engine: $(STRATA_OUT)/strata.node

../../build/cadence/verified.h: ../cadence/web/library.js ../cadence/web/costs.js ../foundry/web/cell.js ../continuity/web/scalar.js
	$(MAKE) -C ../cadence native

$(STRATA_OUT)/strata.node: native/addon.cpp ../foundry/native/node.h $(STRATA_SOURCES)
	mkdir -p $(STRATA_OUT)
	$(CXX) $(STRATA_FLAGS) -O3 -march=native -fPIC -shared $< -o $@

engine-test: engine
	node tests/native.js

$(STRATA_OUT)/strata-audit: native/audit.cpp $(STRATA_SOURCES)
	mkdir -p $(STRATA_OUT)
	$(CXX) $(STRATA_FLAGS) -O1 -g -fno-omit-frame-pointer -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all $< -o $@

engine-audit: engine $(STRATA_OUT)/strata-audit
	ASAN_OPTIONS=detect_leaks=0 node tests/native.js audit
