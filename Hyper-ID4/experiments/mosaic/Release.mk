include Makefile

.PHONY: replay-all transfer supplemental

transfer: native
	sha256sum --quiet -c TRANSFER.sha256
	node transfer/check.js --seed "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

supplemental: native
	python3 -B review/replicates.py
	for i in 2 3 4; do python3 -B lab/review.py evidence/repeat$$i.json || exit 1; done
	python3 -B review/sensitivity.py >$(BUILD)/sensitivity.json
	cmp evidence/sensitivity.json $(BUILD)/sensitivity.json

replay-all: replay transfer supplemental
