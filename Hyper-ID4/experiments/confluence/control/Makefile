BUILD = ../../../build/confluence/control
.PHONY: check

$(BUILD):
	mkdir -p $@

check: | $(BUILD)
	node check.js >$(BUILD)/results.json
	cmp results.json $(BUILD)/results.json
