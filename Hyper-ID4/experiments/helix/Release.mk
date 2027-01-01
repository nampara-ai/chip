include Makefile

.PHONY: replay-all transfer supplemental

transfer: native
	sha256sum --quiet -c TRANSFER.sha256
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

supplemental: native
	python3 -B review/report.py
	cd lab && { sed '/^function campaign/,$$d' campaign.js; cat ../review/limits.js; } | node - >../$(BUILD)/limits.json
	cmp evidence/limits.json $(BUILD)/limits.json

replay-all: replay transfer supplemental
