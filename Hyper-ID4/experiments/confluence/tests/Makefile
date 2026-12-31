BUILD = ../../../build/confluence/tests
.PHONY: check

$(BUILD):
	mkdir -p $@

check: | $(BUILD)
	node check.js >$(BUILD)/guards.json
	cmp guards.json $(BUILD)/guards.json
	node edits.js >$(BUILD)/edits.json
	cmp edits.json $(BUILD)/edits.json
	node offsets.js >$(BUILD)/offsets.json
	cmp offsets.json $(BUILD)/offsets.json
	cat guards.json edits.json
