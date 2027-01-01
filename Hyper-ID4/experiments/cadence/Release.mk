include Makefile

.PHONY: supplements replay-all extra

extra: verify native
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c ALIGNED.sha256
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json
	cmp evidence/transfer.json $(BUILD)/transfer.json
	python3 -B review/aligned.py
	node review/paths.js >$(BUILD)/paths.json
	cmp evidence/paths.json $(BUILD)/paths.json
	node review/recurrence.js >$(BUILD)/recurrence.json
	cmp evidence/recurrence.json $(BUILD)/recurrence.json
	node aligned/check.js "$$(cat evidence/ALIGNED_SEED)" 256 >$(BUILD)/aligned-check.json
	cmp evidence/aligned-check.json $(BUILD)/aligned-check.json
	node aligned/race.js "$$(cat evidence/ALIGNED_SEED)" evidence/aligned-race.json

supplements: extra
	sha256sum --quiet -c RELEASE.sha256
	node review/laws.js >$(BUILD)/laws.json
	cmp evidence/laws.json $(BUILD)/laws.json

replay-all: replay supplements
