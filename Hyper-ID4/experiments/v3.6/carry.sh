set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
compiler=$(command -v gcc)
python3 -B experiments/v3.6/legacy.py "$work/checks.c"
flags="-I. -std=c17 -O3 -march=native -Wall -Wextra -Wpedantic -Werror"
printf '%s\n' '#!/bin/sh' "exec $compiler -DID4_AUDIT \"\$@\"" > "$work/gcc"
chmod +x "$work/gcc"
"$compiler" $flags "$work/checks.c" layer4/jit_compiler.c -ldl -o "$work/checks"
PATH="$work:$PATH" "$work/checks" --audit "$@"
