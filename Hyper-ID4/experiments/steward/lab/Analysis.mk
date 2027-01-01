BUILD = ../../build/steward
.PHONY: sensitivity

sensitivity: verify
	python3 -B lab/sensitivity.py >$(BUILD)/capacity.json
	cmp lab/capacity.json $(BUILD)/capacity.json
