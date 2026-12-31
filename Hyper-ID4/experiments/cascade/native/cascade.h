#ifndef ID4_CASCADE_NATIVE_H
#define ID4_CASCADE_NATIVE_H

#include "../../../include/id4_state.h"

enum { CN_DIGITS=16,CN_VALUES=16,CN_LEVELS=49,CN_LINKS=16 };
typedef struct {
    uint8_t source,target,mode,field,index,digit;
    int8_t scale,bias;
    uint64_t trigger;
} CnLink;

typedef struct {
    uint8_t bytes[256],mask[CN_LINKS],op[CN_LINKS],nw,nl;
    uint64_t publish;
    CnLink link[CN_LINKS];
} CnBoard;

typedef struct {
    uint8_t next,more,reg,flags;
    uint16_t cost,counts[CN_LINKS];
} CnRow;

typedef struct {
    uint8_t pc,digit;
    CnRow row[CN_VALUES];
} CnStage;

typedef struct {
    uint8_t entry,size;
    uint16_t regs;
    CnStage stage[CN_DIGITS];
} CnImage;

typedef struct {
    uint64_t elapsed,rounds,counts[CN_LINKS];
    Id4State state;
    uint16_t partial;
} CnReply;

typedef struct {
    uint64_t lo,hi;
} CnWide;

typedef struct {
    CnWide elapsed,counts[CN_LINKS];
    Id4State state;
} CnPower;

typedef struct CnPlan CnPlan;
CnPlan *cn_build(const CnBoard *board,const CnImage *image);
void cn_free(CnPlan *plan);
size_t cn_bytes(const CnPlan *plan);
bool cn_measure(const CnPlan *plan,Id4State input,uint64_t rounds,CnReply *out);
bool cn_run(const CnPlan *plan,Id4State input,uint64_t clocks,CnReply *out);
bool cn_power(const CnPlan *plan,Id4State input,unsigned exponent,CnPower *out);
#endif
