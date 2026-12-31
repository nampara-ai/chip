set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export OMP_NUM_THREADS=1
for target in native portable
do
    flags="-march=native"
    if [ "$target" = portable ]; then
        flags=""
    fi
    for test in test_avx512 check_batch check_affine
    do
        "${CC:-cc}" -O2 -std=c17 -Wall -Wextra -Werror -Wpedantic -fopenmp $flags \
            -fsanitize=undefined -fno-sanitize-recover=undefined \
            "tests/$test.c" layer2/verifier.c -o "$work/$test"
        "$work/$test"
    done
done
