include Makefile

.PHONY: verify replay-all transfer horizon

verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c HORIZON.sha256
	sha256sum --quiet -c EVIDENCE.sha256

transfer: native
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

horizon: native
	cd lab && { sed '/^function reference/,$$d' race.js; cat ../review/horizon.js; } | $(PIN) node - run "$$(cat ../evidence/SEED)" >../$(BUILD)/horizon.json

replay-all: verify test legacy draw check transfer
	for f in faults sensitivity legacy campaign; do cmp evidence/$$f.json $(BUILD)/$$f.json || exit 1; done
	python3 -B review/report.py
	python3 -B review/horizon.py
