include Makefile

.PHONY: supplements paired replay-all

supplements: verify native | $(BUILD)
	sha256sum --quiet -c PRIMARY.sha256
	sha256sum --quiet -c PAIRED.sha256
	sha256sum --quiet -c TRANSFER.sha256
	node paired/run.js check
	node paired/cache.js >$(BUILD)/cache.json
	cmp evidence/cache.json $(BUILD)/cache.json
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json

paired: verify native | $(BUILD)
	$(PIN) node paired/run.js >$(BUILD)/paired.json

replay-all: replay supplements
