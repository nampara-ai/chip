include Makefile

KEY=$$(cat evidence/PHASE_SEED)
RECORDS=evidence/phase1.json evidence/phase2.json evidence/phase3.json
LEDGERS=legacy mixed moving prior policy laws sensitivity faults memory tail dense transfer networks phaseFixed phaseFaults

.PHONY: verify replay-all independent phase-study reports

verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c PHASE.sha256
	sha256sum --quiet -c EVIDENCE.sha256

independent: native
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json

phase-study: native
	node phase/fixed.js >$(BUILD)/phaseFixed.json
	python3 -B phase/faults.py >$(BUILD)/phaseFaults.json
	node phase/networks.js "$(KEY)" >$(BUILD)/networks.json
	node phase/time.js check "$(KEY)" $(RECORDS)
	python3 -B phase/time.py "$(KEY)" $(RECORDS)

reports:
	python3 -B review/tables.py >$(BUILD)/Timing.md
	python3 -B review/phase.py >$(BUILD)/Phase.md
	python3 -B review/checks.py >$(BUILD)/Checks.md
	for f in Timing Phase Checks;do cmp review/$$f.md $(BUILD)/$$f.md || exit 1; done

replay-all: verify test legacy draw check independent phase-study reports
	for name in $(LEDGERS); do cmp evidence/$$name.json $(BUILD)/$$name.json || exit 1; done
