set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export ASAN_OPTIONS=detect_leaks=0:halt_on_error=1
for suite in test_logic test_regions test_workloads
do
    set -- "tests/$suite.c"
    if [ "$suite" != test_logic ]; then set -- "$@" layer4/jit_compiler.c; fi
    "${CC:-cc}" -O1 -g -std=c17 -Wall -Wextra -Werror -Wpedantic -fno-omit-frame-pointer \
        -fsanitize=address,undefined -fno-sanitize-recover=all "$@" -ldl -o "$tmp/$suite"
    "$tmp/$suite"
done
