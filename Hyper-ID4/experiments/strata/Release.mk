include Makefile

.PHONY: replay-all transfer supplemental anchors

transfer: native
	sha256sum --quiet -c TRANSFER.sha256
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

supplemental: native
	python3 -B review/replicas.py
	for i in 2 3; do python3 -B lab/review.py evidence/repeat$$i.json || exit 1; done
	python3 -B review/sensitivity.py >$(BUILD)/sensitivity.json
	cmp evidence/sensitivity.json $(BUILD)/sensitivity.json

anchors: native
	sha256sum --quiet -c FROZEN.sha256
	cd lab && { sed '/^function packet/,$$d' race.js; cat ../review/anchors.js; } | node - check "$$(cat ../evidence/SEED)" >../$(BUILD)/anchors.json
	cmp evidence/anchors.json $(BUILD)/anchors.json

replay-all: replay transfer supplemental anchors
