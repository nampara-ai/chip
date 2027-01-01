BUILD = ../../../build/steward/tests
.PHONY: check

check:
	mkdir -p $(BUILD)
	for name in decisions controls stress inputs; do node $$name.js >$(BUILD)/$$name.json && cmp $$name.json $(BUILD)/$$name.json || exit 1; done
	cat $(BUILD)/*.json
