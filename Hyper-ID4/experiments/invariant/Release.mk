include Makefile

FIXED=algebra observer policy sparse trajectory faults
HISTORY=legacy mixed moving prior memory tail dense historical
FRESH=observers clocks long
LEDGERS=$(FIXED) $(HISTORY) $(FRESH) transfer batch retest newBase newBatch trial
PRICES=evidence/price1.json evidence/price2.json evidence/price3.json
SECOND=$$(cat evidence/BATCH_SEED)

.PHONY: verify independent reports replay-all compose trial-check

verify: frozen
	sha256sum --quiet -c TRANSFER.sha256
	sha256sum --quiet -c BATCH.sha256
	sha256sum --quiet -c TRIAL.sha256
	sha256sum --quiet -c EVIDENCE.sha256

independent: native
	node transfer/check.js "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/transfer.json

compose: native
	node batch/test.js >$(BUILD)/batch.json
	bash batch/retest.sh "$$(cat evidence/TRANSFER_SEED)" >$(BUILD)/retest.json
	node transfer/check.js "$(SECOND)" >$(BUILD)/newBase.json
	bash batch/retest.sh "$(SECOND)" >$(BUILD)/newBatch.json
	bash batch/price.sh "$(SECOND)" $(addprefix ../,$(PRICES))

trial-check: native
	node trial/check.js "$$(cat evidence/TRIAL_SEED)" >$(BUILD)/trial.json

reports: native
	node review/activity.js >$(BUILD)/Activity.md
	cmp review/Activity.md $(BUILD)/Activity.md
	python3 -B review/tables.py >$(BUILD)/Timing.md
	cmp review/Timing.md $(BUILD)/Timing.md
	python3 -B batch/digests.py
	python3 -B review/extra.py >$(BUILD)/Batch.md
	cmp review/Batch.md $(BUILD)/Batch.md

replay-all: verify test legacy draw check independent compose trial-check reports
	for name in $(LEDGERS); do cmp evidence/$$name.json $(BUILD)/$$name.json || exit 1; done
