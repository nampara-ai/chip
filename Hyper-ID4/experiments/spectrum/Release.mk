include Makefile

.PHONY: verify replay-all transfer diagnostics

verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c EVIDENCE.sha256

transfer: native
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	node review/memory.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/memory.json

diagnostics: native
	node review/order.js >$(BUILD)/order.json
	python3 -B review/tables.py >$(BUILD)/Timing.md
	python3 -B review/summary.py >$(BUILD)/Checks.md
	cmp review/Timing.md $(BUILD)/Timing.md
	cmp review/Checks.md $(BUILD)/Checks.md

replay-all: verify test legacy draw check transfer diagnostics
	for name in faults sensitivity campaign mixed moving legacy drift transfer memory order; do cmp evidence/$$name.json $(BUILD)/$$name.json || exit 1; done
