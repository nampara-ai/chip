NODE = node

.PHONY: check pilot extended audit

check: pilot extended audit

pilot:
	$(NODE) run.js --pilot pilot.json

extended:
	$(NODE) run.js results.json

audit:
	$(NODE) audit.js
