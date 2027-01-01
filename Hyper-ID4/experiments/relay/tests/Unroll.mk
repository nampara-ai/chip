.PHONY: full scalar_audit

full: replay scalar_audit

scalar_audit: validate
	gcc $(FLAGS) -O3 tests/unroll.c -o $(BUILD)/unroll
	gcc $(FLAGS) -O1 -g -no-pie -fsanitize=address,undefined -fno-sanitize-recover=all tests/unroll.c -o $(BUILD)/full-audit
	for name in known blind; do $(PY) tests/unroll.py $(BUILD)/bench/$$name-input.json >$(BUILD)/raw-$$name && $(BUILD)/unroll <$(BUILD)/raw-$$name >$(BUILD)/checked-$$name && ASAN_OPTIONS=detect_leaks=0 $(BUILD)/full-audit <$(BUILD)/raw-$$name >$(BUILD)/sanitized-$$name && cmp $(BUILD)/checked-$$name $(BUILD)/sanitized-$$name && cmp tests/$$name.txt $(BUILD)/checked-$$name || exit 1; done
	$(PY) tests/group.py >$(BUILD)/groups.json
	cmp bench/groups.json $(BUILD)/groups.json
	sed -n '/^```js$$/,/^```$$/p' API.md | sed '1d;$$d' >$(BUILD)/example.js
	node <$(BUILD)/example.js >$(BUILD)/example.txt
	printf 'dense steward amortized\n4294967296 true\n' | cmp - $(BUILD)/example.txt
