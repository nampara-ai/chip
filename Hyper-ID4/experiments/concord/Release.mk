include Makefile
include lift/Checks.mk

LEDGERS=$(addprefix fixed_,$(FIXED)) faults signal grid transfer outside

.PHONY: verify independent reports replay-all outside-check compare

verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c LIFT.sha256
	sha256sum --quiet -c OUTSIDE.sha256
	sha256sum --quiet -c EVIDENCE.sha256

independent: native
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json

reports: native
	python3 -B review/tables.py >$(BUILD)/Timing.md
	python3 -B review/prices.py >$(BUILD)/Prices.md
	node review/activity.js >$(BUILD)/Activity.md
	for f in Timing Prices Activity;do cmp review/$$f.md $(BUILD)/$$f.md || exit 1;done

outside-check: native
	node outside/check.js "$$(cat evidence/OUTSIDE_SEED)" >$(BUILD)/outside.json
	node review/bounds.js >$(BUILD)/Bounds.md
	cmp review/Bounds.md $(BUILD)/Bounds.md

replay-all: verify lift-check test legacy draw check independent reports outside-check
	$(MAKE) -f Release.mk compare

compare:
	for f in $(LEDGERS) $(LRESULTS);do cmp evidence/$$f.json $(BUILD)/$$f.json || exit 1;done
