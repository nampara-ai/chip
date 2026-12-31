PY = python3 -B
WORK = $(abspath ../../../../build/cascade/native/revised)
export OMP_NUM_THREADS = 1

.PHONY: check verify

check: verify
	$(MAKE) -C .. check BUILD=$(WORK)

verify:
	cd ../.. && sha256sum --quiet -c FROZEN.sha256
	mkdir -p $(WORK)
	test "$$(grep -Fc 'require("../web/cascade.js")' ../emit.js)" = 1
	cd .. && sed 's|require("../web/cascade.js")|require("../web/first.js")|' emit.js | node - >$(WORK)/first
	cd .. && node emit.js >$(WORK)/images
	cmp $(WORK)/first $(WORK)/images
	cd $(WORK) && sha256sum images >stream.sha256
	cmp stream.sha256 $(WORK)/stream.sha256
	$(PY) ../verify.py samples.csv deploy.json >$(WORK)/revised.json
	cmp summary.json $(WORK)/revised.json
	node replay.js
