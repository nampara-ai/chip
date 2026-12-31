set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export ASAN_OPTIONS=detect_leaks=0:halt_on_error=1
for mode in native exact; do
    for suite in symbolic gauntlet; do
        source="experiments/v3.3/$suite.c"
        if test "$mode" = exact; then
            sed 's/jit_compile_rom(/jit_compile_exact(/' "$source" > "$dir/$suite.c"
            source="$dir/$suite.c"
        fi
        set -- "$source"
        if test "$suite" = gauntlet; then set -- "$@" layer4/jit_compiler.c; fi
        for variant in release instrumented; do
            echo "$mode $variant $suite"
            flags="-O3 -march=native"
            if test "$variant" = instrumented; then
                flags="-O1 -g -fno-pie -no-pie -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all"
            fi
            gcc -I. -std=c17 -Wall -Wextra -Wpedantic -Werror $flags "$@" -ldl -o "$dir/test"
            "$dir/test"
        done
    done
done
