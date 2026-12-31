CC ?= cc
CFLAGS ?= -O3
build/cpu_mna: cpu_mna.c cpu_bus.h wire_proto.h src/locked.h src/args.h src/nodal.h device/ideal.h circuits/id4.h
	mkdir -p build
	$(CC) -std=c17 -ffp-contract=off $(CFLAGS) -Wall -Wextra -Wpedantic -Werror cpu_mna.c -lm -o $@
