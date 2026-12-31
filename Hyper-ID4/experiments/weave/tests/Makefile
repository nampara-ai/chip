BUILD = ../../../build/weave/tests
.PHONY: check

$(BUILD):
	mkdir -p $@

check: | $(BUILD)
	for name in check span graph faults; do node $$name.js >$(BUILD)/$$name.json && cmp $$name.json $(BUILD)/$$name.json || exit 1; done
	cat check.json graph.json
