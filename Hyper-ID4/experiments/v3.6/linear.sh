set -eu
export ASAN_OPTIONS=detect_leaks=0:halt_on_error=1
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cc=$(command -v gcc)
for mode in release audit sanitize; do
    echo "$mode"
    flags="-O3 -march=native"
    unset REQUIRE_AUDIT
    if [ "$mode" = sanitize ]; then
        flags="-O1 -g -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all"
    fi
    if [ "$mode" != release ]; then
        printf '%s\n' '#!/bin/sh' "exec $cc \"\$@\" -DID4_AUDIT $flags" > "$tmp/gcc"
        chmod +x "$tmp/gcc"
        export REQUIRE_AUDIT=1
    fi
    "$cc" -std=c17 -Wall -Wextra -Wpedantic -Werror -fno-pie -no-pie $flags experiments/v3.5/test_linear.c layer4/jit_compiler.c -ldl -o "$tmp/linear"
    PATH="$tmp:$PATH" "$tmp/linear"
done
