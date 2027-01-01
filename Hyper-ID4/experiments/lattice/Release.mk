include Makefile

.PHONY: replay-all transfer supplemental

transfer: native
	sha256sum --quiet -c TRANSFER.sha256
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

supplemental: native
	cd lab && { sed '/^function command/,$$d' campaign.js; cat ../review/windows.js; } | node - >../$(BUILD)/windows.json
	cmp evidence/windows.json $(BUILD)/windows.json
	python3 -B review/report.py

replay-all: replay transfer supplemental
