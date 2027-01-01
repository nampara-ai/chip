BUILD = ../../../build/continuity/segments
.PHONY: frozen dev prepare check

$(BUILD):
	mkdir -p $@

frozen:
	cd .. && sha256sum --quiet -c FROZEN.sha256
	$(MAKE) -C ../../prism verify

dev: | $(BUILD)
	node challenge.js "$$(printf %064d 0)" >$(BUILD)/dev.json

prepare: frozen | $(BUILD)
	node challenge.js "$$(cat ../lab/SEED)" >$(BUILD)/results.json

check: prepare
	cmp results.json $(BUILD)/results.json
