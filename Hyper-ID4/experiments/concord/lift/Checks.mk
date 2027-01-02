LKEY=$$(cat evidence/LIFT_SEED)
LFILES=evidence/trial1.json evidence/trial2.json evidence/trial3.json
LRESULTS=lift-faults repair lift-signal lift-grid unseen-signal unseen-grid unextended extended
.PHONY: lift-verify lift-run lift-test lift-panels lift-transfer lift-base lift-check

lift-verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c LIFT.sha256

lift-run: lift-verify native
	set -C; for i in 1 2 3;do $(PIN) node lift/trial.js run "$(LKEY)" >evidence/trial$$i.json || exit 1;done

lift-test: native
	python3 -B lift/faults.py >$(BUILD)/lift-faults.json
	bash lift/replay.sh "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/repair.json

lift-panels: native
	bash lift/panels.sh "$(SEED)" lift
	bash lift/panels.sh "$(LKEY)" unseen

lift-transfer: native
	bash lift/replay.sh "$(LKEY)" >$(BUILD)/extended.json

lift-base: native
	node transfer/check.js "$(LKEY)" >$(BUILD)/unextended.json

lift-check: lift-verify lift-test lift-panels lift-transfer lift-base
	node lift/trial.js check "$(LKEY)" $(LFILES)
	python3 -B lift/check.py $(BUILD)
