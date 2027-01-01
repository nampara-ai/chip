#ifndef FOUNDRY_PLAN_H
#define FOUNDRY_PLAN_H

#include <stdint.h>
#include <stddef.h>

#define HEADER 272
#define STRIDE 272
#define PACKET 1624
#define INPUT 64
#define ELAPSED 584
#define ROUNDS 1104

typedef struct Plan Plan;
Plan *load_plan(const uint8_t *,size_t);
void release_plan(Plan *);
const char *execute(Plan *,uint8_t *,size_t);

#endif
