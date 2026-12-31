#include <stdint.h>
typedef struct { uint64_t ram; uint16_t regs; uint8_t pc; uint8_t flags; } Id4State;
#ifdef ID4_AUDIT
volatile uint64_t id4_rounds, id4_region_cycles, id4_plain;
#define ID4_STEP() (++id4_plain)
#else
#define ID4_STEP() ((void)0)
#endif
static __attribute__((noinline,noclone)) uint64_t region_9(Id4State *st, uint64_t cycles) {
  uint32_t ram=st->ram;
  uint64_t f0=(st->flags >> 0)&1;
  uint64_t f1=(st->flags >> 1)&1;
  uint64_t f2=(st->flags >> 2)&1;
  uint64_t f3=(st->flags >> 3)&1;
  uint64_t r0 = (st->regs >> 0) & 15;
  uint64_t r1 = (st->regs >> 4) & 15;
  uint64_t r2 = (st->regs >> 8) & 15;
  uint64_t r3 = (st->regs >> 12) & 15;
  do {
    const uint64_t b0=0, b1=1;
    const uint64_t b2 = ((uint64_t)ram >> 0)&1;
    const uint64_t b3 = ((uint64_t)ram >> 1)&1;
    const uint64_t b4 = ((uint64_t)ram >> 2)&1;
    const uint64_t b5 = ((uint64_t)ram >> 3)&1;
    const uint64_t b6 = ((uint64_t)ram >> 4)&1;
    const uint64_t b7 = ((uint64_t)ram >> 5)&1;
    const uint64_t b8 = ((uint64_t)ram >> 6)&1;
    const uint64_t b9 = ((uint64_t)ram >> 7)&1;
    const uint64_t b10 = ((uint64_t)ram >> 8)&1;
    const uint64_t b11 = ((uint64_t)ram >> 9)&1;
    const uint64_t b12 = ((uint64_t)ram >> 10)&1;
    const uint64_t b13 = ((uint64_t)ram >> 11)&1;
    const uint64_t b14 = ((uint64_t)ram >> 12)&1;
    const uint64_t b15 = ((uint64_t)ram >> 13)&1;
    const uint64_t b16 = ((uint64_t)ram >> 14)&1;
    const uint64_t b17 = ((uint64_t)ram >> 15)&1;
    const uint64_t b18 = ((uint64_t)ram >> 16)&1;
    const uint64_t b19 = ((uint64_t)ram >> 17)&1;
    const uint64_t b20 = ((uint64_t)ram >> 18)&1;
    const uint64_t b21 = ((uint64_t)ram >> 19)&1;
    const uint64_t b22 = ((uint64_t)ram >> 20)&1;
    const uint64_t b23 = ((uint64_t)ram >> 21)&1;
    const uint64_t b24 = ((uint64_t)ram >> 22)&1;
    const uint64_t b25 = ((uint64_t)ram >> 23)&1;
    const uint64_t b26 = ((uint64_t)ram >> 24)&1;
    const uint64_t b27 = ((uint64_t)ram >> 25)&1;
    const uint64_t b28 = ((uint64_t)ram >> 26)&1;
    const uint64_t b29 = ((uint64_t)ram >> 27)&1;
    const uint64_t b30 = ((uint64_t)ram >> 28)&1;
    const uint64_t b31 = ((uint64_t)ram >> 29)&1;
    const uint64_t b32 = ((uint64_t)ram >> 30)&1;
    const uint64_t b33 = ((uint64_t)ram >> 31)&1;
    const uint64_t b34 = ((uint64_t)ram >> 32)&1;
    const uint64_t b35 = ((uint64_t)ram >> 33)&1;
    const uint64_t b36 = ((uint64_t)ram >> 34)&1;
    const uint64_t b37 = ((uint64_t)ram >> 35)&1;
    const uint64_t b38 = ((uint64_t)ram >> 36)&1;
    const uint64_t b39 = ((uint64_t)ram >> 37)&1;
    const uint64_t b40 = ((uint64_t)ram >> 38)&1;
    const uint64_t b41 = ((uint64_t)ram >> 39)&1;
    const uint64_t b42 = ((uint64_t)ram >> 40)&1;
    const uint64_t b43 = ((uint64_t)ram >> 41)&1;
    const uint64_t b44 = ((uint64_t)ram >> 42)&1;
    const uint64_t b45 = ((uint64_t)ram >> 43)&1;
    const uint64_t b46 = ((uint64_t)ram >> 44)&1;
    const uint64_t b47 = ((uint64_t)ram >> 45)&1;
    const uint64_t b48 = ((uint64_t)ram >> 46)&1;
    const uint64_t b49 = ((uint64_t)ram >> 47)&1;
    const uint64_t b50 = ((uint64_t)ram >> 48)&1;
    const uint64_t b51 = ((uint64_t)ram >> 49)&1;
    const uint64_t b52 = ((uint64_t)ram >> 50)&1;
    const uint64_t b53 = ((uint64_t)ram >> 51)&1;
    const uint64_t b54 = ((uint64_t)ram >> 52)&1;
    const uint64_t b55 = ((uint64_t)ram >> 53)&1;
    const uint64_t b56 = ((uint64_t)ram >> 54)&1;
    const uint64_t b57 = ((uint64_t)ram >> 55)&1;
    const uint64_t b58 = ((uint64_t)ram >> 56)&1;
    const uint64_t b59 = ((uint64_t)ram >> 57)&1;
    const uint64_t b60 = ((uint64_t)ram >> 58)&1;
    const uint64_t b61 = ((uint64_t)ram >> 59)&1;
    const uint64_t b62 = ((uint64_t)ram >> 60)&1;
    const uint64_t b63 = ((uint64_t)ram >> 61)&1;
    const uint64_t b64 = ((uint64_t)ram >> 62)&1;
    const uint64_t b65 = ((uint64_t)ram >> 63)&1;
    const uint64_t b66 = (r0 >> 0)&1;
    const uint64_t b67 = (r0 >> 1)&1;
    const uint64_t b68 = (r0 >> 2)&1;
    const uint64_t b69 = (r0 >> 3)&1;
    const uint64_t b70 = (r1 >> 0)&1;
    const uint64_t b71 = (r1 >> 1)&1;
    const uint64_t b72 = (r1 >> 2)&1;
    const uint64_t b73 = (r1 >> 3)&1;
    const uint64_t b74 = (r2 >> 0)&1;
    const uint64_t b75 = (r2 >> 1)&1;
    const uint64_t b76 = (r2 >> 2)&1;
    const uint64_t b77 = (r2 >> 3)&1;
    const uint64_t b78 = (r3 >> 0)&1;
    const uint64_t b79 = (r3 >> 1)&1;
    const uint64_t b80 = (r3 >> 2)&1;
    const uint64_t b81 = (r3 >> 3)&1;
    const uint64_t b82 = f0;
    const uint64_t b83 = f1;
    const uint64_t b84 = f2;
    const uint64_t b85 = f3;
    const uint64_t b86 = b2 | b3;
    const uint64_t b87 = b4 | b86;
    const uint64_t b88 = b5 | b87;
    const uint64_t b89 = b1 ^ b88;
    const uint64_t b90 = b1 ^ b87;
    const uint64_t b91 = b6 | b7;
    const uint64_t b92 = b8 | b91;
    const uint64_t b93 = b9 | b92;
    const uint64_t b94 = b1 ^ b93;
    const uint64_t b95 = b1 ^ b92;
    const uint64_t b96 = b5 & b95;
    const uint64_t b97 = b95 ^ b96;
    const uint64_t b98 = b10 | b11;
    const uint64_t b99 = b12 | b98;
    const uint64_t b100 = b13 | b99;
    const uint64_t b101 = b1 ^ b100;
    const uint64_t b102 = b1 ^ b99;
    const uint64_t b103 = b9 & b102;
    const uint64_t b104 = b102 ^ b103;
    const uint64_t b105 = b14 | b15;
    const uint64_t b106 = b16 | b105;
    const uint64_t b107 = b17 | b106;
    const uint64_t b108 = b1 ^ b107;
    const uint64_t b109 = b1 ^ b106;
    const uint64_t b110 = b13 & b109;
    const uint64_t b111 = b109 ^ b110;
    const uint64_t b112 = b18 | b19;
    const uint64_t b113 = b20 | b112;
    const uint64_t b114 = b21 | b113;
    const uint64_t b115 = b1 ^ b114;
    const uint64_t b116 = b1 ^ b113;
    const uint64_t b117 = b17 & b116;
    const uint64_t b118 = b116 ^ b117;
    const uint64_t b119 = b22 | b23;
    const uint64_t b120 = b24 | b119;
    const uint64_t b121 = b25 | b120;
    const uint64_t b122 = b1 ^ b121;
    const uint64_t b123 = b1 ^ b120;
    const uint64_t b124 = b21 & b123;
    const uint64_t b125 = b123 ^ b124;
    const uint64_t b126 = b26 | b27;
    const uint64_t b127 = b28 | b126;
    const uint64_t b128 = b29 | b127;
    const uint64_t b129 = b1 ^ b128;
    const uint64_t b130 = b1 ^ b127;
    const uint64_t b131 = b25 & b130;
    const uint64_t b132 = b130 ^ b131;
    const uint64_t b133 = b30 | b31;
    const uint64_t b134 = b32 | b133;
    const uint64_t b135 = b33 | b134;
    const uint64_t b136 = b1 ^ b135;
    const uint64_t b137 = b1 ^ b134;
    const uint64_t b138 = b29 & b137;
    const uint64_t b139 = b137 ^ b138;
    const uint64_t b140 = b1 ^ b2;
    const uint64_t b141 = b1 ^ b3;
    const uint64_t b142 = b2 ^ b33;
    const uint64_t b143 = b3 ^ b33;
    const uint64_t b144 = b33 & b90;
    const uint64_t b145 = b90 ^ b144;
    const uint64_t b146 = b21 | b22;
    const uint64_t b147 = b23 | b146;
    const uint64_t b148 = b24 | b147;
    const uint64_t b149 = b1 ^ b148;
    const uint64_t b150 = b1 ^ b23;
    const uint64_t b151 = b146 | b150;
    const uint64_t b152 = b24 | b151;
    const uint64_t b153 = b1 ^ b152;
    const uint64_t b154 = b23 ^ b33;
    const uint64_t b155 = b149 ^ b153;
    const uint64_t b156 = b33 & b155;
    const uint64_t b157 = b149 ^ b156;
    const uint64_t b158 = b33 | b142;
    const uint64_t b159 = b143 | b158;
    const uint64_t b160 = b4 | b159;
    const uint64_t b161 = b1 ^ b160;
    r0 = b33 | (b142<<1) | (b143<<2) | (b4<<3);
    r1 = b1 | (b0<<1) | (b0<<2) | (b0<<3);
    r2 = b1 | (b1<<1) | (b1<<2) | (b0<<3);
    r3 = b0 | (b0<<1) | (b1<<2) | (b0<<3);
    f0 = b161;
    f1 = b33;
    f2 = b4;
    f3 = b85;
    ram = 0ULL
      ^ (((uint64_t)ram << 1) & 0x00000000fffffffeULL)
      ^ ((0ULL - b33) & 0x0000000000400007ULL);
    cycles -= 59;
    __asm__ volatile("" : "+r"(cycles));
#ifdef ID4_AUDIT
    ++id4_rounds; id4_region_cycles += 59;
#endif
  } while (cycles >= 59);
  st->ram=(st->ram & 0xffffffff00000000ULL) | ram;
  st->regs=r0|(r1<<4)|(r2<<8)|(r3<<12); st->flags=f0|(f1<<1)|(f2<<2)|(f3<<3);
  return cycles;
}
void id4_jit_exec(Id4State *st, uint64_t cycles) {
  if (cycles == 0) return;
  uint64_t ram = st->ram;
  uint32_t r0 = st->regs & 15U;
  uint32_t r1 = (st->regs >> 4) & 15U;
  uint32_t r2 = (st->regs >> 8) & 15U;
  uint32_t r3 = (st->regs >> 12) & 15U;
  uint32_t f  = st->flags;
  uint32_t pc = st->pc;
  static const void * const fast_tab[256] = {
    &&F_0,
    &&F_1,
    &&F_2,
    &&F_3,
    &&F_4,
    &&F_5,
    &&F_6,
    &&F_7,
    &&F_8,
    &&F_9,
    &&F_10,
    &&F_11,
    &&F_12,
    &&F_13,
    &&F_14,
    &&F_15,
    &&F_16,
    &&F_17,
    &&F_18,
    &&F_19,
    &&F_20,
    &&F_21,
    &&F_22,
    &&F_23,
    &&F_24,
    &&F_25,
    &&F_26,
    &&F_27,
    &&F_28,
    &&F_29,
    &&F_30,
    &&F_31,
    &&F_32,
    &&F_33,
    &&F_34,
    &&F_35,
    &&F_36,
    &&F_37,
    &&F_38,
    &&F_39,
    &&F_40,
    &&F_41,
    &&F_42,
    &&F_43,
    &&F_44,
    &&F_45,
    &&F_46,
    &&F_47,
    &&F_48,
    &&F_49,
    &&F_50,
    &&F_51,
    &&F_52,
    &&F_53,
    &&F_54,
    &&F_55,
    &&F_56,
    &&F_57,
    &&F_58,
    &&F_59,
    &&F_60,
    &&F_61,
    &&F_62,
    &&F_63,
    &&F_64,
    &&F_65,
    &&F_66,
    &&F_67,
    &&F_68,
    &&F_69,
    &&F_70,
    &&F_71,
    &&F_72,
    &&F_73,
    &&F_74,
    &&F_75,
    &&F_76,
    &&F_77,
    &&F_78,
    &&F_79,
    &&F_80,
    &&F_81,
    &&F_82,
    &&F_83,
    &&F_84,
    &&F_85,
    &&F_86,
    &&F_87,
    &&F_88,
    &&F_89,
    &&F_90,
    &&F_91,
    &&F_92,
    &&F_93,
    &&F_94,
    &&F_95,
    &&F_96,
    &&F_97,
    &&F_98,
    &&F_99,
    &&F_100,
    &&F_101,
    &&F_102,
    &&F_103,
    &&F_104,
    &&F_105,
    &&F_106,
    &&F_107,
    &&F_108,
    &&F_109,
    &&F_110,
    &&F_111,
    &&F_112,
    &&F_113,
    &&F_114,
    &&F_115,
    &&F_116,
    &&F_117,
    &&F_118,
    &&F_119,
    &&F_120,
    &&F_121,
    &&F_122,
    &&F_123,
    &&F_124,
    &&F_125,
    &&F_126,
    &&F_127,
    &&F_128,
    &&F_129,
    &&F_130,
    &&F_131,
    &&F_132,
    &&F_133,
    &&F_134,
    &&F_135,
    &&F_136,
    &&F_137,
    &&F_138,
    &&F_139,
    &&F_140,
    &&F_141,
    &&F_142,
    &&F_143,
    &&F_144,
    &&F_145,
    &&F_146,
    &&F_147,
    &&F_148,
    &&F_149,
    &&F_150,
    &&F_151,
    &&F_152,
    &&F_153,
    &&F_154,
    &&F_155,
    &&F_156,
    &&F_157,
    &&F_158,
    &&F_159,
    &&F_160,
    &&F_161,
    &&F_162,
    &&F_163,
    &&F_164,
    &&F_165,
    &&F_166,
    &&F_167,
    &&F_168,
    &&F_169,
    &&F_170,
    &&F_171,
    &&F_172,
    &&F_173,
    &&F_174,
    &&F_175,
    &&F_176,
    &&F_177,
    &&F_178,
    &&F_179,
    &&F_180,
    &&F_181,
    &&F_182,
    &&F_183,
    &&F_184,
    &&F_185,
    &&F_186,
    &&F_187,
    &&F_188,
    &&F_189,
    &&F_190,
    &&F_191,
    &&F_192,
    &&F_193,
    &&F_194,
    &&F_195,
    &&F_196,
    &&F_197,
    &&F_198,
    &&F_199,
    &&F_200,
    &&F_201,
    &&F_202,
    &&F_203,
    &&F_204,
    &&F_205,
    &&F_206,
    &&F_207,
    &&F_208,
    &&F_209,
    &&F_210,
    &&F_211,
    &&F_212,
    &&F_213,
    &&F_214,
    &&F_215,
    &&F_216,
    &&F_217,
    &&F_218,
    &&F_219,
    &&F_220,
    &&F_221,
    &&F_222,
    &&F_223,
    &&F_224,
    &&F_225,
    &&F_226,
    &&F_227,
    &&F_228,
    &&F_229,
    &&F_230,
    &&F_231,
    &&F_232,
    &&F_233,
    &&F_234,
    &&F_235,
    &&F_236,
    &&F_237,
    &&F_238,
    &&F_239,
    &&F_240,
    &&F_241,
    &&F_242,
    &&F_243,
    &&F_244,
    &&F_245,
    &&F_246,
    &&F_247,
    &&F_248,
    &&F_249,
    &&F_250,
    &&F_251,
    &&F_252,
    &&F_253,
    &&F_254,
    &&F_255
  };
  static const void * const tail_tab[256] = {
    &&T_0,
    &&T_1,
    &&T_2,
    &&T_3,
    &&T_4,
    &&T_5,
    &&T_6,
    &&T_7,
    &&T_8,
    &&T_9,
    &&T_10,
    &&T_11,
    &&T_12,
    &&T_13,
    &&T_14,
    &&T_15,
    &&T_16,
    &&T_17,
    &&T_18,
    &&T_19,
    &&T_20,
    &&T_21,
    &&T_22,
    &&T_23,
    &&T_24,
    &&T_25,
    &&T_26,
    &&T_27,
    &&T_28,
    &&T_29,
    &&T_30,
    &&T_31,
    &&T_32,
    &&T_33,
    &&T_34,
    &&T_35,
    &&T_36,
    &&T_37,
    &&T_38,
    &&T_39,
    &&T_40,
    &&T_41,
    &&T_42,
    &&T_43,
    &&T_44,
    &&T_45,
    &&T_46,
    &&T_47,
    &&T_48,
    &&T_49,
    &&T_50,
    &&T_51,
    &&T_52,
    &&T_53,
    &&T_54,
    &&T_55,
    &&T_56,
    &&T_57,
    &&T_58,
    &&T_59,
    &&T_60,
    &&T_61,
    &&T_62,
    &&T_63,
    &&T_64,
    &&T_65,
    &&T_66,
    &&T_67,
    &&T_68,
    &&T_69,
    &&T_70,
    &&T_71,
    &&T_72,
    &&T_73,
    &&T_74,
    &&T_75,
    &&T_76,
    &&T_77,
    &&T_78,
    &&T_79,
    &&T_80,
    &&T_81,
    &&T_82,
    &&T_83,
    &&T_84,
    &&T_85,
    &&T_86,
    &&T_87,
    &&T_88,
    &&T_89,
    &&T_90,
    &&T_91,
    &&T_92,
    &&T_93,
    &&T_94,
    &&T_95,
    &&T_96,
    &&T_97,
    &&T_98,
    &&T_99,
    &&T_100,
    &&T_101,
    &&T_102,
    &&T_103,
    &&T_104,
    &&T_105,
    &&T_106,
    &&T_107,
    &&T_108,
    &&T_109,
    &&T_110,
    &&T_111,
    &&T_112,
    &&T_113,
    &&T_114,
    &&T_115,
    &&T_116,
    &&T_117,
    &&T_118,
    &&T_119,
    &&T_120,
    &&T_121,
    &&T_122,
    &&T_123,
    &&T_124,
    &&T_125,
    &&T_126,
    &&T_127,
    &&T_128,
    &&T_129,
    &&T_130,
    &&T_131,
    &&T_132,
    &&T_133,
    &&T_134,
    &&T_135,
    &&T_136,
    &&T_137,
    &&T_138,
    &&T_139,
    &&T_140,
    &&T_141,
    &&T_142,
    &&T_143,
    &&T_144,
    &&T_145,
    &&T_146,
    &&T_147,
    &&T_148,
    &&T_149,
    &&T_150,
    &&T_151,
    &&T_152,
    &&T_153,
    &&T_154,
    &&T_155,
    &&T_156,
    &&T_157,
    &&T_158,
    &&T_159,
    &&T_160,
    &&T_161,
    &&T_162,
    &&T_163,
    &&T_164,
    &&T_165,
    &&T_166,
    &&T_167,
    &&T_168,
    &&T_169,
    &&T_170,
    &&T_171,
    &&T_172,
    &&T_173,
    &&T_174,
    &&T_175,
    &&T_176,
    &&T_177,
    &&T_178,
    &&T_179,
    &&T_180,
    &&T_181,
    &&T_182,
    &&T_183,
    &&T_184,
    &&T_185,
    &&T_186,
    &&T_187,
    &&T_188,
    &&T_189,
    &&T_190,
    &&T_191,
    &&T_192,
    &&T_193,
    &&T_194,
    &&T_195,
    &&T_196,
    &&T_197,
    &&T_198,
    &&T_199,
    &&T_200,
    &&T_201,
    &&T_202,
    &&T_203,
    &&T_204,
    &&T_205,
    &&T_206,
    &&T_207,
    &&T_208,
    &&T_209,
    &&T_210,
    &&T_211,
    &&T_212,
    &&T_213,
    &&T_214,
    &&T_215,
    &&T_216,
    &&T_217,
    &&T_218,
    &&T_219,
    &&T_220,
    &&T_221,
    &&T_222,
    &&T_223,
    &&T_224,
    &&T_225,
    &&T_226,
    &&T_227,
    &&T_228,
    &&T_229,
    &&T_230,
    &&T_231,
    &&T_232,
    &&T_233,
    &&T_234,
    &&T_235,
    &&T_236,
    &&T_237,
    &&T_238,
    &&T_239,
    &&T_240,
    &&T_241,
    &&T_242,
    &&T_243,
    &&T_244,
    &&T_245,
    &&T_246,
    &&T_247,
    &&T_248,
    &&T_249,
    &&T_250,
    &&T_251,
    &&T_252,
    &&T_253,
    &&T_254,
    &&T_255
  };
  if (cycles > 32) goto *fast_tab[pc]; else goto *tail_tab[pc];
F_0:
  ID4_STEP();
  r0 = 1U;
  ID4_STEP();
  r1 = r0;
  ID4_STEP();
  r0 = 7U;
  ID4_STEP();
  r2 = r0;
  ID4_STEP();
  r0 = 4U;
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 9U; if (cycles <= 32U) goto T_9; goto F_9;
F_1:
  ID4_STEP();
  r1 = r0;
  ID4_STEP();
  r0 = 7U;
  ID4_STEP();
  r2 = r0;
  ID4_STEP();
  r0 = 4U;
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 8U; if (cycles <= 32U) goto T_9; goto F_9;
F_2:
  ID4_STEP();
  r0 = 7U;
  ID4_STEP();
  r2 = r0;
  ID4_STEP();
  r0 = 4U;
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 7U; if (cycles <= 32U) goto T_9; goto F_9;
F_3:
  ID4_STEP();
  r2 = r0;
  ID4_STEP();
  r0 = 4U;
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 6U; if (cycles <= 32U) goto T_9; goto F_9;
F_4:
  ID4_STEP();
  r0 = 4U;
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 5U; if (cycles <= 32U) goto T_9; goto F_9;
F_5:
  ID4_STEP();
  r3 = r0;
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 4U; if (cycles <= 32U) goto T_9; goto F_9;
F_6:
  ID4_STEP();
  r0 = 2U;
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 3U; if (cycles <= 32U) goto T_9; goto F_9;
F_7:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_9; goto F_9;
F_8:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_9; goto F_9;
F_9:
  if (cycles >= 59 && f <= 15 && r1 == 1 && r2 == 7 && r3 == 4) {
    Id4State tmp={ram,r0|(r1<<4)|(r2<<8)|(r3<<12),9,f};
    cycles=region_9(&tmp, cycles); ram=tmp.ram; f=tmp.flags;
    r0=(tmp.regs >> 0)&15;
    r1=(tmp.regs >> 4)&15;
    r2=(tmp.regs >> 8)&15;
    r3=(tmp.regs >> 12)&15;
    if(!cycles){pc=9;goto DONE;}
    goto T_9;
  }
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>4)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 5U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_17; goto F_17; }
  else    { if (cycles <= 32U) goto T_14; goto F_14; }
F_10:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>4)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 4U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_17; goto F_17; }
  else    { if (cycles <= 32U) goto T_14; goto F_14; }
F_11:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>4)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_17; goto F_17; }
  else    { if (cycles <= 32U) goto T_14; goto F_14; }
F_12:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>4)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_17; goto F_17; }
  else    { if (cycles <= 32U) goto T_14; goto F_14; }
F_13:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_17; goto F_17; }
  else    { if (cycles <= 32U) goto T_14; goto F_14; }
F_14:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_19; goto F_19;
F_15:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_19; goto F_19;
F_16:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_9; goto F_9;
F_17:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_19; goto F_19;
F_18:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_19; goto F_19;
F_19:
  ID4_STEP();
  ram = (ram & ~(240ULL)) | ((uint64_t)r0 << 4);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>8)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_25; goto F_25; }
  else    { if (cycles <= 32U) goto T_22; goto F_22; }
F_20:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>8)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_25; goto F_25; }
  else    { if (cycles <= 32U) goto T_22; goto F_22; }
F_21:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_25; goto F_25; }
  else    { if (cycles <= 32U) goto T_22; goto F_22; }
F_22:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_27; goto F_27;
F_23:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_27; goto F_27;
F_24:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_16; goto F_16;
F_25:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_27; goto F_27;
F_26:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_27; goto F_27;
F_27:
  ID4_STEP();
  ram = (ram & ~(3840ULL)) | ((uint64_t)r0 << 8);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>12)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_33; goto F_33; }
  else    { if (cycles <= 32U) goto T_30; goto F_30; }
F_28:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>12)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_33; goto F_33; }
  else    { if (cycles <= 32U) goto T_30; goto F_30; }
F_29:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_33; goto F_33; }
  else    { if (cycles <= 32U) goto T_30; goto F_30; }
F_30:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_35; goto F_35;
F_31:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_35; goto F_35;
F_32:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_24; goto F_24;
F_33:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_35; goto F_35;
F_34:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_35; goto F_35;
F_35:
  ID4_STEP();
  ram = (ram & ~(61440ULL)) | ((uint64_t)r0 << 12);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>16)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_41; goto F_41; }
  else    { if (cycles <= 32U) goto T_38; goto F_38; }
F_36:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>16)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_41; goto F_41; }
  else    { if (cycles <= 32U) goto T_38; goto F_38; }
F_37:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_41; goto F_41; }
  else    { if (cycles <= 32U) goto T_38; goto F_38; }
F_38:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_43; goto F_43;
F_39:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_43; goto F_43;
F_40:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_32; goto F_32;
F_41:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_43; goto F_43;
F_42:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_43; goto F_43;
F_43:
  ID4_STEP();
  ram = (ram & ~(983040ULL)) | ((uint64_t)r0 << 16);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_49; goto F_49; }
  else    { if (cycles <= 32U) goto T_46; goto F_46; }
F_44:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_49; goto F_49; }
  else    { if (cycles <= 32U) goto T_46; goto F_46; }
F_45:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_49; goto F_49; }
  else    { if (cycles <= 32U) goto T_46; goto F_46; }
F_46:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_51; goto F_51;
F_47:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_51; goto F_51;
F_48:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_40; goto F_40;
F_49:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_51; goto F_51;
F_50:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_51; goto F_51;
F_51:
  ID4_STEP();
  ram = (ram & ~(15728640ULL)) | ((uint64_t)r0 << 20);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>24)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_57; goto F_57; }
  else    { if (cycles <= 32U) goto T_54; goto F_54; }
F_52:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>24)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_57; goto F_57; }
  else    { if (cycles <= 32U) goto T_54; goto F_54; }
F_53:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_57; goto F_57; }
  else    { if (cycles <= 32U) goto T_54; goto F_54; }
F_54:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_59; goto F_59;
F_55:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_59; goto F_59;
F_56:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_48; goto F_48;
F_57:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_59; goto F_59;
F_58:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_59; goto F_59;
F_59:
  ID4_STEP();
  ram = (ram & ~(251658240ULL)) | ((uint64_t)r0 << 24);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>28)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_65; goto F_65; }
  else    { if (cycles <= 32U) goto T_62; goto F_62; }
F_60:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>28)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_65; goto F_65; }
  else    { if (cycles <= 32U) goto T_62; goto F_62; }
F_61:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_65; goto F_65; }
  else    { if (cycles <= 32U) goto T_62; goto F_62; }
F_62:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_67; goto F_67;
F_63:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_67; goto F_67;
F_64:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_56; goto F_56;
F_65:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 2U; if (cycles <= 32U) goto T_67; goto F_67;
F_66:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  cycles -= 1U; if (cycles <= 32U) goto T_67; goto F_67;
F_67:
  ID4_STEP();
  ram = (ram & ~(4026531840ULL)) | ((uint64_t)r0 << 28);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_73; goto F_73; }
  else    { if (cycles <= 32U) goto T_70; goto F_70; }
F_68:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_73; goto F_73; }
  else    { if (cycles <= 32U) goto T_70; goto F_70; }
F_69:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_73; goto F_73; }
  else    { if (cycles <= 32U) goto T_70; goto F_70; }
F_70:
  ID4_STEP();
  { uint32_t v=(r0 | r0)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_75; goto F_75;
F_71:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_75; goto F_75;
F_72:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_64; goto F_64;
F_73:
  ID4_STEP();
  { uint32_t v=(r0 ^ r2)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_75; goto F_75;
F_74:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_75; goto F_75;
F_75:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_81; goto F_81; }
  else    { if (cycles <= 32U) goto T_78; goto F_78; }
F_76:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_81; goto F_81; }
  else    { if (cycles <= 32U) goto T_78; goto F_78; }
F_77:
  ID4_STEP();
  cycles -= 1U;
  if ((f & 2U)) { if (cycles <= 32U) goto T_81; goto F_81; }
  else    { if (cycles <= 32U) goto T_78; goto F_78; }
F_78:
  ID4_STEP();
  { uint32_t v=(r0 | r0)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_83; goto F_83;
F_79:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_83; goto F_83;
F_80:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_72; goto F_72;
F_81:
  ID4_STEP();
  { uint32_t v=(r0 ^ r3)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_83; goto F_83;
F_82:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_83; goto F_83;
F_83:
  ID4_STEP();
  ram = (ram & ~(15728640ULL)) | ((uint64_t)r0 << 20);
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 3U; if (cycles <= 32U) goto T_80; goto F_80;
F_84:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_80; goto F_80;
F_85:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_80; goto F_80;
F_86:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_102; goto F_102;
F_87:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_103; goto F_103;
F_88:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_104; goto F_104;
F_89:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_105; goto F_105;
F_90:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_106; goto F_106;
F_91:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_107; goto F_107;
F_92:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_108; goto F_108;
F_93:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_109; goto F_109;
F_94:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_110; goto F_110;
F_95:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_111; goto F_111;
F_96:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_112; goto F_112;
F_97:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_113; goto F_113;
F_98:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_114; goto F_114;
F_99:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_115; goto F_115;
F_100:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_116; goto F_116;
F_101:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_117; goto F_117;
F_102:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_118; goto F_118;
F_103:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_119; goto F_119;
F_104:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_120; goto F_120;
F_105:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_121; goto F_121;
F_106:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_122; goto F_122;
F_107:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_123; goto F_123;
F_108:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_124; goto F_124;
F_109:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_125; goto F_125;
F_110:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_126; goto F_126;
F_111:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_127; goto F_127;
F_112:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_128; goto F_128;
F_113:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_129; goto F_129;
F_114:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_130; goto F_130;
F_115:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_131; goto F_131;
F_116:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_132; goto F_132;
F_117:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_133; goto F_133;
F_118:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_134; goto F_134;
F_119:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_135; goto F_135;
F_120:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_136; goto F_136;
F_121:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_137; goto F_137;
F_122:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_138; goto F_138;
F_123:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_139; goto F_139;
F_124:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_140; goto F_140;
F_125:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_141; goto F_141;
F_126:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_142; goto F_142;
F_127:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_143; goto F_143;
F_128:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_144; goto F_144;
F_129:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_145; goto F_145;
F_130:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_146; goto F_146;
F_131:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_147; goto F_147;
F_132:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_148; goto F_148;
F_133:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_149; goto F_149;
F_134:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_150; goto F_150;
F_135:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_151; goto F_151;
F_136:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_152; goto F_152;
F_137:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_153; goto F_153;
F_138:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_154; goto F_154;
F_139:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_155; goto F_155;
F_140:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_156; goto F_156;
F_141:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_157; goto F_157;
F_142:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_158; goto F_158;
F_143:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_159; goto F_159;
F_144:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_160; goto F_160;
F_145:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_161; goto F_161;
F_146:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_162; goto F_162;
F_147:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_163; goto F_163;
F_148:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_164; goto F_164;
F_149:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_165; goto F_165;
F_150:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_166; goto F_166;
F_151:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_167; goto F_167;
F_152:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_168; goto F_168;
F_153:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_169; goto F_169;
F_154:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_170; goto F_170;
F_155:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_171; goto F_171;
F_156:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_172; goto F_172;
F_157:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_173; goto F_173;
F_158:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_174; goto F_174;
F_159:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_175; goto F_175;
F_160:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_176; goto F_176;
F_161:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_177; goto F_177;
F_162:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_178; goto F_178;
F_163:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_179; goto F_179;
F_164:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_180; goto F_180;
F_165:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_181; goto F_181;
F_166:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_182; goto F_182;
F_167:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_183; goto F_183;
F_168:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_184; goto F_184;
F_169:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_185; goto F_185;
F_170:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_186; goto F_186;
F_171:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_187; goto F_187;
F_172:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_188; goto F_188;
F_173:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_189; goto F_189;
F_174:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_190; goto F_190;
F_175:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_191; goto F_191;
F_176:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_192; goto F_192;
F_177:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_193; goto F_193;
F_178:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_194; goto F_194;
F_179:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_195; goto F_195;
F_180:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_196; goto F_196;
F_181:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_197; goto F_197;
F_182:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_198; goto F_198;
F_183:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_199; goto F_199;
F_184:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_200; goto F_200;
F_185:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_201; goto F_201;
F_186:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_202; goto F_202;
F_187:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_203; goto F_203;
F_188:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_204; goto F_204;
F_189:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_205; goto F_205;
F_190:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_206; goto F_206;
F_191:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_207; goto F_207;
F_192:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_208; goto F_208;
F_193:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_209; goto F_209;
F_194:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_210; goto F_210;
F_195:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_211; goto F_211;
F_196:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_212; goto F_212;
F_197:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_213; goto F_213;
F_198:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_214; goto F_214;
F_199:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_215; goto F_215;
F_200:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_216; goto F_216;
F_201:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_217; goto F_217;
F_202:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_218; goto F_218;
F_203:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_219; goto F_219;
F_204:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_220; goto F_220;
F_205:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_221; goto F_221;
F_206:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_222; goto F_222;
F_207:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_223; goto F_223;
F_208:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_224; goto F_224;
F_209:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_225; goto F_225;
F_210:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_226; goto F_226;
F_211:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_227; goto F_227;
F_212:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_228; goto F_228;
F_213:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_229; goto F_229;
F_214:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_230; goto F_230;
F_215:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_231; goto F_231;
F_216:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_232; goto F_232;
F_217:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_233; goto F_233;
F_218:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_234; goto F_234;
F_219:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_235; goto F_235;
F_220:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_236; goto F_236;
F_221:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_237; goto F_237;
F_222:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_238; goto F_238;
F_223:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_239; goto F_239;
F_224:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_240; goto F_240;
F_225:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_241; goto F_241;
F_226:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_242; goto F_242;
F_227:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_243; goto F_243;
F_228:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_244; goto F_244;
F_229:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_245; goto F_245;
F_230:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_246; goto F_246;
F_231:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_247; goto F_247;
F_232:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_248; goto F_248;
F_233:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_249; goto F_249;
F_234:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_250; goto F_250;
F_235:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_251; goto F_251;
F_236:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_252; goto F_252;
F_237:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_253; goto F_253;
F_238:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_254; goto F_254;
F_239:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_255; goto F_255;
F_240:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 16U; if (cycles <= 32U) goto T_0; goto F_0;
F_241:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 15U; if (cycles <= 32U) goto T_0; goto F_0;
F_242:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 14U; if (cycles <= 32U) goto T_0; goto F_0;
F_243:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 13U; if (cycles <= 32U) goto T_0; goto F_0;
F_244:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 12U; if (cycles <= 32U) goto T_0; goto F_0;
F_245:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 11U; if (cycles <= 32U) goto T_0; goto F_0;
F_246:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 10U; if (cycles <= 32U) goto T_0; goto F_0;
F_247:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 9U; if (cycles <= 32U) goto T_0; goto F_0;
F_248:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 8U; if (cycles <= 32U) goto T_0; goto F_0;
F_249:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 7U; if (cycles <= 32U) goto T_0; goto F_0;
F_250:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 6U; if (cycles <= 32U) goto T_0; goto F_0;
F_251:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 5U; if (cycles <= 32U) goto T_0; goto F_0;
F_252:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 4U; if (cycles <= 32U) goto T_0; goto F_0;
F_253:
  ID4_STEP();
  ID4_STEP();
  ID4_STEP();
  cycles -= 3U; if (cycles <= 32U) goto T_0; goto F_0;
F_254:
  ID4_STEP();
  ID4_STEP();
  cycles -= 2U; if (cycles <= 32U) goto T_0; goto F_0;
F_255:
  ID4_STEP();
  cycles -= 1U; if (cycles <= 32U) goto T_0; goto F_0;
T_0:
  ID4_STEP();
  r0 = 1U;
  if (--cycles == 0) { pc = 1U; goto DONE; }
  goto T_1;
T_1:
  ID4_STEP();
  r1 = r0;
  if (--cycles == 0) { pc = 2U; goto DONE; }
  goto T_2;
T_2:
  ID4_STEP();
  r0 = 7U;
  if (--cycles == 0) { pc = 3U; goto DONE; }
  goto T_3;
T_3:
  ID4_STEP();
  r2 = r0;
  if (--cycles == 0) { pc = 4U; goto DONE; }
  goto T_4;
T_4:
  ID4_STEP();
  r0 = 4U;
  if (--cycles == 0) { pc = 5U; goto DONE; }
  goto T_5;
T_5:
  ID4_STEP();
  r3 = r0;
  if (--cycles == 0) { pc = 6U; goto DONE; }
  goto T_6;
T_6:
  ID4_STEP();
  r0 = 2U;
  if (--cycles == 0) { pc = 7U; goto DONE; }
  goto T_7;
T_7:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  if (--cycles == 0) { pc = 8U; goto DONE; }
  goto T_8;
T_8:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 9U; goto DONE; }
  goto T_9;
T_9:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 10U; goto DONE; }
  goto T_10;
T_10:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 11U; goto DONE; }
  goto T_11;
T_11:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  if (--cycles == 0) { pc = 12U; goto DONE; }
  goto T_12;
T_12:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>4)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 13U; goto DONE; }
  goto T_13;
T_13:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 17U : 14U; goto DONE; }
  if (f & 2U) goto T_17; else goto T_14;
T_14:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 15U; goto DONE; }
  goto T_15;
T_15:
  ID4_STEP();
  if (--cycles == 0) { pc = 19U; goto DONE; }
  goto T_19;
T_16:
  ID4_STEP();
  if (--cycles == 0) { pc = 9U; goto DONE; }
  goto T_9;
T_17:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 18U; goto DONE; }
  goto T_18;
T_18:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 19U; goto DONE; }
  goto T_19;
T_19:
  ID4_STEP();
  ram = (ram & ~(240ULL)) | ((uint64_t)r0 << 4);
  if (--cycles == 0) { pc = 20U; goto DONE; }
  goto T_20;
T_20:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>8)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 21U; goto DONE; }
  goto T_21;
T_21:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 25U : 22U; goto DONE; }
  if (f & 2U) goto T_25; else goto T_22;
T_22:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 23U; goto DONE; }
  goto T_23;
T_23:
  ID4_STEP();
  if (--cycles == 0) { pc = 27U; goto DONE; }
  goto T_27;
T_24:
  ID4_STEP();
  if (--cycles == 0) { pc = 16U; goto DONE; }
  goto T_16;
T_25:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 26U; goto DONE; }
  goto T_26;
T_26:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 27U; goto DONE; }
  goto T_27;
T_27:
  ID4_STEP();
  ram = (ram & ~(3840ULL)) | ((uint64_t)r0 << 8);
  if (--cycles == 0) { pc = 28U; goto DONE; }
  goto T_28;
T_28:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>12)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 29U; goto DONE; }
  goto T_29;
T_29:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 33U : 30U; goto DONE; }
  if (f & 2U) goto T_33; else goto T_30;
T_30:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 31U; goto DONE; }
  goto T_31;
T_31:
  ID4_STEP();
  if (--cycles == 0) { pc = 35U; goto DONE; }
  goto T_35;
T_32:
  ID4_STEP();
  if (--cycles == 0) { pc = 24U; goto DONE; }
  goto T_24;
T_33:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 34U; goto DONE; }
  goto T_34;
T_34:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 35U; goto DONE; }
  goto T_35;
T_35:
  ID4_STEP();
  ram = (ram & ~(61440ULL)) | ((uint64_t)r0 << 12);
  if (--cycles == 0) { pc = 36U; goto DONE; }
  goto T_36;
T_36:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>16)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 37U; goto DONE; }
  goto T_37;
T_37:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 41U : 38U; goto DONE; }
  if (f & 2U) goto T_41; else goto T_38;
T_38:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 39U; goto DONE; }
  goto T_39;
T_39:
  ID4_STEP();
  if (--cycles == 0) { pc = 43U; goto DONE; }
  goto T_43;
T_40:
  ID4_STEP();
  if (--cycles == 0) { pc = 32U; goto DONE; }
  goto T_32;
T_41:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 42U; goto DONE; }
  goto T_42;
T_42:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 43U; goto DONE; }
  goto T_43;
T_43:
  ID4_STEP();
  ram = (ram & ~(983040ULL)) | ((uint64_t)r0 << 16);
  if (--cycles == 0) { pc = 44U; goto DONE; }
  goto T_44;
T_44:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 45U; goto DONE; }
  goto T_45;
T_45:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 49U : 46U; goto DONE; }
  if (f & 2U) goto T_49; else goto T_46;
T_46:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 47U; goto DONE; }
  goto T_47;
T_47:
  ID4_STEP();
  if (--cycles == 0) { pc = 51U; goto DONE; }
  goto T_51;
T_48:
  ID4_STEP();
  if (--cycles == 0) { pc = 40U; goto DONE; }
  goto T_40;
T_49:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 50U; goto DONE; }
  goto T_50;
T_50:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 51U; goto DONE; }
  goto T_51;
T_51:
  ID4_STEP();
  ram = (ram & ~(15728640ULL)) | ((uint64_t)r0 << 20);
  if (--cycles == 0) { pc = 52U; goto DONE; }
  goto T_52;
T_52:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>24)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 53U; goto DONE; }
  goto T_53;
T_53:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 57U : 54U; goto DONE; }
  if (f & 2U) goto T_57; else goto T_54;
T_54:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 55U; goto DONE; }
  goto T_55;
T_55:
  ID4_STEP();
  if (--cycles == 0) { pc = 59U; goto DONE; }
  goto T_59;
T_56:
  ID4_STEP();
  if (--cycles == 0) { pc = 48U; goto DONE; }
  goto T_48;
T_57:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 58U; goto DONE; }
  goto T_58;
T_58:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 59U; goto DONE; }
  goto T_59;
T_59:
  ID4_STEP();
  ram = (ram & ~(251658240ULL)) | ((uint64_t)r0 << 24);
  if (--cycles == 0) { pc = 60U; goto DONE; }
  goto T_60;
T_60:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>28)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 61U; goto DONE; }
  goto T_61;
T_61:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 65U : 62U; goto DONE; }
  if (f & 2U) goto T_65; else goto T_62;
T_62:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 63U; goto DONE; }
  goto T_63;
T_63:
  ID4_STEP();
  if (--cycles == 0) { pc = 67U; goto DONE; }
  goto T_67;
T_64:
  ID4_STEP();
  if (--cycles == 0) { pc = 56U; goto DONE; }
  goto T_56;
T_65:
  ID4_STEP();
  { uint32_t a=r0, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); r0=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 66U; goto DONE; }
  goto T_66;
T_66:
  ID4_STEP();
  { uint32_t v=(r0 | r1)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 67U; goto DONE; }
  goto T_67;
T_67:
  ID4_STEP();
  ram = (ram & ~(4026531840ULL)) | ((uint64_t)r0 << 28);
  if (--cycles == 0) { pc = 68U; goto DONE; }
  goto T_68;
T_68:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 69U; goto DONE; }
  goto T_69;
T_69:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 73U : 70U; goto DONE; }
  if (f & 2U) goto T_73; else goto T_70;
T_70:
  ID4_STEP();
  { uint32_t v=(r0 | r0)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 71U; goto DONE; }
  goto T_71;
T_71:
  ID4_STEP();
  if (--cycles == 0) { pc = 75U; goto DONE; }
  goto T_75;
T_72:
  ID4_STEP();
  if (--cycles == 0) { pc = 64U; goto DONE; }
  goto T_64;
T_73:
  ID4_STEP();
  { uint32_t v=(r0 ^ r2)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 74U; goto DONE; }
  goto T_74;
T_74:
  ID4_STEP();
  if (--cycles == 0) { pc = 75U; goto DONE; }
  goto T_75;
T_75:
  ID4_STEP();
  ram = (ram & ~(15ULL)) | ((uint64_t)r0 << 0);
  if (--cycles == 0) { pc = 76U; goto DONE; }
  goto T_76;
T_76:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>20)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 77U; goto DONE; }
  goto T_77;
T_77:
  ID4_STEP();
  if (--cycles == 0) { pc = (f & 2U) ? 81U : 78U; goto DONE; }
  if (f & 2U) goto T_81; else goto T_78;
T_78:
  ID4_STEP();
  { uint32_t v=(r0 | r0)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 79U; goto DONE; }
  goto T_79;
T_79:
  ID4_STEP();
  if (--cycles == 0) { pc = 83U; goto DONE; }
  goto T_83;
T_80:
  ID4_STEP();
  if (--cycles == 0) { pc = 72U; goto DONE; }
  goto T_72;
T_81:
  ID4_STEP();
  { uint32_t v=(r0 ^ r3)&15U; r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 82U; goto DONE; }
  goto T_82;
T_82:
  ID4_STEP();
  if (--cycles == 0) { pc = 83U; goto DONE; }
  goto T_83;
T_83:
  ID4_STEP();
  ram = (ram & ~(15728640ULL)) | ((uint64_t)r0 << 20);
  if (--cycles == 0) { pc = 84U; goto DONE; }
  goto T_84;
T_84:
  ID4_STEP();
  { uint32_t v=(uint32_t)((ram>>0)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }
  if (--cycles == 0) { pc = 85U; goto DONE; }
  goto T_85;
T_85:
  ID4_STEP();
  if (--cycles == 0) { pc = 80U; goto DONE; }
  goto T_80;
T_86:
  ID4_STEP();
  if (--cycles == 0) { pc = 87U; goto DONE; }
  goto T_87;
T_87:
  ID4_STEP();
  if (--cycles == 0) { pc = 88U; goto DONE; }
  goto T_88;
T_88:
  ID4_STEP();
  if (--cycles == 0) { pc = 89U; goto DONE; }
  goto T_89;
T_89:
  ID4_STEP();
  if (--cycles == 0) { pc = 90U; goto DONE; }
  goto T_90;
T_90:
  ID4_STEP();
  if (--cycles == 0) { pc = 91U; goto DONE; }
  goto T_91;
T_91:
  ID4_STEP();
  if (--cycles == 0) { pc = 92U; goto DONE; }
  goto T_92;
T_92:
  ID4_STEP();
  if (--cycles == 0) { pc = 93U; goto DONE; }
  goto T_93;
T_93:
  ID4_STEP();
  if (--cycles == 0) { pc = 94U; goto DONE; }
  goto T_94;
T_94:
  ID4_STEP();
  if (--cycles == 0) { pc = 95U; goto DONE; }
  goto T_95;
T_95:
  ID4_STEP();
  if (--cycles == 0) { pc = 96U; goto DONE; }
  goto T_96;
T_96:
  ID4_STEP();
  if (--cycles == 0) { pc = 97U; goto DONE; }
  goto T_97;
T_97:
  ID4_STEP();
  if (--cycles == 0) { pc = 98U; goto DONE; }
  goto T_98;
T_98:
  ID4_STEP();
  if (--cycles == 0) { pc = 99U; goto DONE; }
  goto T_99;
T_99:
  ID4_STEP();
  if (--cycles == 0) { pc = 100U; goto DONE; }
  goto T_100;
T_100:
  ID4_STEP();
  if (--cycles == 0) { pc = 101U; goto DONE; }
  goto T_101;
T_101:
  ID4_STEP();
  if (--cycles == 0) { pc = 102U; goto DONE; }
  goto T_102;
T_102:
  ID4_STEP();
  if (--cycles == 0) { pc = 103U; goto DONE; }
  goto T_103;
T_103:
  ID4_STEP();
  if (--cycles == 0) { pc = 104U; goto DONE; }
  goto T_104;
T_104:
  ID4_STEP();
  if (--cycles == 0) { pc = 105U; goto DONE; }
  goto T_105;
T_105:
  ID4_STEP();
  if (--cycles == 0) { pc = 106U; goto DONE; }
  goto T_106;
T_106:
  ID4_STEP();
  if (--cycles == 0) { pc = 107U; goto DONE; }
  goto T_107;
T_107:
  ID4_STEP();
  if (--cycles == 0) { pc = 108U; goto DONE; }
  goto T_108;
T_108:
  ID4_STEP();
  if (--cycles == 0) { pc = 109U; goto DONE; }
  goto T_109;
T_109:
  ID4_STEP();
  if (--cycles == 0) { pc = 110U; goto DONE; }
  goto T_110;
T_110:
  ID4_STEP();
  if (--cycles == 0) { pc = 111U; goto DONE; }
  goto T_111;
T_111:
  ID4_STEP();
  if (--cycles == 0) { pc = 112U; goto DONE; }
  goto T_112;
T_112:
  ID4_STEP();
  if (--cycles == 0) { pc = 113U; goto DONE; }
  goto T_113;
T_113:
  ID4_STEP();
  if (--cycles == 0) { pc = 114U; goto DONE; }
  goto T_114;
T_114:
  ID4_STEP();
  if (--cycles == 0) { pc = 115U; goto DONE; }
  goto T_115;
T_115:
  ID4_STEP();
  if (--cycles == 0) { pc = 116U; goto DONE; }
  goto T_116;
T_116:
  ID4_STEP();
  if (--cycles == 0) { pc = 117U; goto DONE; }
  goto T_117;
T_117:
  ID4_STEP();
  if (--cycles == 0) { pc = 118U; goto DONE; }
  goto T_118;
T_118:
  ID4_STEP();
  if (--cycles == 0) { pc = 119U; goto DONE; }
  goto T_119;
T_119:
  ID4_STEP();
  if (--cycles == 0) { pc = 120U; goto DONE; }
  goto T_120;
T_120:
  ID4_STEP();
  if (--cycles == 0) { pc = 121U; goto DONE; }
  goto T_121;
T_121:
  ID4_STEP();
  if (--cycles == 0) { pc = 122U; goto DONE; }
  goto T_122;
T_122:
  ID4_STEP();
  if (--cycles == 0) { pc = 123U; goto DONE; }
  goto T_123;
T_123:
  ID4_STEP();
  if (--cycles == 0) { pc = 124U; goto DONE; }
  goto T_124;
T_124:
  ID4_STEP();
  if (--cycles == 0) { pc = 125U; goto DONE; }
  goto T_125;
T_125:
  ID4_STEP();
  if (--cycles == 0) { pc = 126U; goto DONE; }
  goto T_126;
T_126:
  ID4_STEP();
  if (--cycles == 0) { pc = 127U; goto DONE; }
  goto T_127;
T_127:
  ID4_STEP();
  if (--cycles == 0) { pc = 128U; goto DONE; }
  goto T_128;
T_128:
  ID4_STEP();
  if (--cycles == 0) { pc = 129U; goto DONE; }
  goto T_129;
T_129:
  ID4_STEP();
  if (--cycles == 0) { pc = 130U; goto DONE; }
  goto T_130;
T_130:
  ID4_STEP();
  if (--cycles == 0) { pc = 131U; goto DONE; }
  goto T_131;
T_131:
  ID4_STEP();
  if (--cycles == 0) { pc = 132U; goto DONE; }
  goto T_132;
T_132:
  ID4_STEP();
  if (--cycles == 0) { pc = 133U; goto DONE; }
  goto T_133;
T_133:
  ID4_STEP();
  if (--cycles == 0) { pc = 134U; goto DONE; }
  goto T_134;
T_134:
  ID4_STEP();
  if (--cycles == 0) { pc = 135U; goto DONE; }
  goto T_135;
T_135:
  ID4_STEP();
  if (--cycles == 0) { pc = 136U; goto DONE; }
  goto T_136;
T_136:
  ID4_STEP();
  if (--cycles == 0) { pc = 137U; goto DONE; }
  goto T_137;
T_137:
  ID4_STEP();
  if (--cycles == 0) { pc = 138U; goto DONE; }
  goto T_138;
T_138:
  ID4_STEP();
  if (--cycles == 0) { pc = 139U; goto DONE; }
  goto T_139;
T_139:
  ID4_STEP();
  if (--cycles == 0) { pc = 140U; goto DONE; }
  goto T_140;
T_140:
  ID4_STEP();
  if (--cycles == 0) { pc = 141U; goto DONE; }
  goto T_141;
T_141:
  ID4_STEP();
  if (--cycles == 0) { pc = 142U; goto DONE; }
  goto T_142;
T_142:
  ID4_STEP();
  if (--cycles == 0) { pc = 143U; goto DONE; }
  goto T_143;
T_143:
  ID4_STEP();
  if (--cycles == 0) { pc = 144U; goto DONE; }
  goto T_144;
T_144:
  ID4_STEP();
  if (--cycles == 0) { pc = 145U; goto DONE; }
  goto T_145;
T_145:
  ID4_STEP();
  if (--cycles == 0) { pc = 146U; goto DONE; }
  goto T_146;
T_146:
  ID4_STEP();
  if (--cycles == 0) { pc = 147U; goto DONE; }
  goto T_147;
T_147:
  ID4_STEP();
  if (--cycles == 0) { pc = 148U; goto DONE; }
  goto T_148;
T_148:
  ID4_STEP();
  if (--cycles == 0) { pc = 149U; goto DONE; }
  goto T_149;
T_149:
  ID4_STEP();
  if (--cycles == 0) { pc = 150U; goto DONE; }
  goto T_150;
T_150:
  ID4_STEP();
  if (--cycles == 0) { pc = 151U; goto DONE; }
  goto T_151;
T_151:
  ID4_STEP();
  if (--cycles == 0) { pc = 152U; goto DONE; }
  goto T_152;
T_152:
  ID4_STEP();
  if (--cycles == 0) { pc = 153U; goto DONE; }
  goto T_153;
T_153:
  ID4_STEP();
  if (--cycles == 0) { pc = 154U; goto DONE; }
  goto T_154;
T_154:
  ID4_STEP();
  if (--cycles == 0) { pc = 155U; goto DONE; }
  goto T_155;
T_155:
  ID4_STEP();
  if (--cycles == 0) { pc = 156U; goto DONE; }
  goto T_156;
T_156:
  ID4_STEP();
  if (--cycles == 0) { pc = 157U; goto DONE; }
  goto T_157;
T_157:
  ID4_STEP();
  if (--cycles == 0) { pc = 158U; goto DONE; }
  goto T_158;
T_158:
  ID4_STEP();
  if (--cycles == 0) { pc = 159U; goto DONE; }
  goto T_159;
T_159:
  ID4_STEP();
  if (--cycles == 0) { pc = 160U; goto DONE; }
  goto T_160;
T_160:
  ID4_STEP();
  if (--cycles == 0) { pc = 161U; goto DONE; }
  goto T_161;
T_161:
  ID4_STEP();
  if (--cycles == 0) { pc = 162U; goto DONE; }
  goto T_162;
T_162:
  ID4_STEP();
  if (--cycles == 0) { pc = 163U; goto DONE; }
  goto T_163;
T_163:
  ID4_STEP();
  if (--cycles == 0) { pc = 164U; goto DONE; }
  goto T_164;
T_164:
  ID4_STEP();
  if (--cycles == 0) { pc = 165U; goto DONE; }
  goto T_165;
T_165:
  ID4_STEP();
  if (--cycles == 0) { pc = 166U; goto DONE; }
  goto T_166;
T_166:
  ID4_STEP();
  if (--cycles == 0) { pc = 167U; goto DONE; }
  goto T_167;
T_167:
  ID4_STEP();
  if (--cycles == 0) { pc = 168U; goto DONE; }
  goto T_168;
T_168:
  ID4_STEP();
  if (--cycles == 0) { pc = 169U; goto DONE; }
  goto T_169;
T_169:
  ID4_STEP();
  if (--cycles == 0) { pc = 170U; goto DONE; }
  goto T_170;
T_170:
  ID4_STEP();
  if (--cycles == 0) { pc = 171U; goto DONE; }
  goto T_171;
T_171:
  ID4_STEP();
  if (--cycles == 0) { pc = 172U; goto DONE; }
  goto T_172;
T_172:
  ID4_STEP();
  if (--cycles == 0) { pc = 173U; goto DONE; }
  goto T_173;
T_173:
  ID4_STEP();
  if (--cycles == 0) { pc = 174U; goto DONE; }
  goto T_174;
T_174:
  ID4_STEP();
  if (--cycles == 0) { pc = 175U; goto DONE; }
  goto T_175;
T_175:
  ID4_STEP();
  if (--cycles == 0) { pc = 176U; goto DONE; }
  goto T_176;
T_176:
  ID4_STEP();
  if (--cycles == 0) { pc = 177U; goto DONE; }
  goto T_177;
T_177:
  ID4_STEP();
  if (--cycles == 0) { pc = 178U; goto DONE; }
  goto T_178;
T_178:
  ID4_STEP();
  if (--cycles == 0) { pc = 179U; goto DONE; }
  goto T_179;
T_179:
  ID4_STEP();
  if (--cycles == 0) { pc = 180U; goto DONE; }
  goto T_180;
T_180:
  ID4_STEP();
  if (--cycles == 0) { pc = 181U; goto DONE; }
  goto T_181;
T_181:
  ID4_STEP();
  if (--cycles == 0) { pc = 182U; goto DONE; }
  goto T_182;
T_182:
  ID4_STEP();
  if (--cycles == 0) { pc = 183U; goto DONE; }
  goto T_183;
T_183:
  ID4_STEP();
  if (--cycles == 0) { pc = 184U; goto DONE; }
  goto T_184;
T_184:
  ID4_STEP();
  if (--cycles == 0) { pc = 185U; goto DONE; }
  goto T_185;
T_185:
  ID4_STEP();
  if (--cycles == 0) { pc = 186U; goto DONE; }
  goto T_186;
T_186:
  ID4_STEP();
  if (--cycles == 0) { pc = 187U; goto DONE; }
  goto T_187;
T_187:
  ID4_STEP();
  if (--cycles == 0) { pc = 188U; goto DONE; }
  goto T_188;
T_188:
  ID4_STEP();
  if (--cycles == 0) { pc = 189U; goto DONE; }
  goto T_189;
T_189:
  ID4_STEP();
  if (--cycles == 0) { pc = 190U; goto DONE; }
  goto T_190;
T_190:
  ID4_STEP();
  if (--cycles == 0) { pc = 191U; goto DONE; }
  goto T_191;
T_191:
  ID4_STEP();
  if (--cycles == 0) { pc = 192U; goto DONE; }
  goto T_192;
T_192:
  ID4_STEP();
  if (--cycles == 0) { pc = 193U; goto DONE; }
  goto T_193;
T_193:
  ID4_STEP();
  if (--cycles == 0) { pc = 194U; goto DONE; }
  goto T_194;
T_194:
  ID4_STEP();
  if (--cycles == 0) { pc = 195U; goto DONE; }
  goto T_195;
T_195:
  ID4_STEP();
  if (--cycles == 0) { pc = 196U; goto DONE; }
  goto T_196;
T_196:
  ID4_STEP();
  if (--cycles == 0) { pc = 197U; goto DONE; }
  goto T_197;
T_197:
  ID4_STEP();
  if (--cycles == 0) { pc = 198U; goto DONE; }
  goto T_198;
T_198:
  ID4_STEP();
  if (--cycles == 0) { pc = 199U; goto DONE; }
  goto T_199;
T_199:
  ID4_STEP();
  if (--cycles == 0) { pc = 200U; goto DONE; }
  goto T_200;
T_200:
  ID4_STEP();
  if (--cycles == 0) { pc = 201U; goto DONE; }
  goto T_201;
T_201:
  ID4_STEP();
  if (--cycles == 0) { pc = 202U; goto DONE; }
  goto T_202;
T_202:
  ID4_STEP();
  if (--cycles == 0) { pc = 203U; goto DONE; }
  goto T_203;
T_203:
  ID4_STEP();
  if (--cycles == 0) { pc = 204U; goto DONE; }
  goto T_204;
T_204:
  ID4_STEP();
  if (--cycles == 0) { pc = 205U; goto DONE; }
  goto T_205;
T_205:
  ID4_STEP();
  if (--cycles == 0) { pc = 206U; goto DONE; }
  goto T_206;
T_206:
  ID4_STEP();
  if (--cycles == 0) { pc = 207U; goto DONE; }
  goto T_207;
T_207:
  ID4_STEP();
  if (--cycles == 0) { pc = 208U; goto DONE; }
  goto T_208;
T_208:
  ID4_STEP();
  if (--cycles == 0) { pc = 209U; goto DONE; }
  goto T_209;
T_209:
  ID4_STEP();
  if (--cycles == 0) { pc = 210U; goto DONE; }
  goto T_210;
T_210:
  ID4_STEP();
  if (--cycles == 0) { pc = 211U; goto DONE; }
  goto T_211;
T_211:
  ID4_STEP();
  if (--cycles == 0) { pc = 212U; goto DONE; }
  goto T_212;
T_212:
  ID4_STEP();
  if (--cycles == 0) { pc = 213U; goto DONE; }
  goto T_213;
T_213:
  ID4_STEP();
  if (--cycles == 0) { pc = 214U; goto DONE; }
  goto T_214;
T_214:
  ID4_STEP();
  if (--cycles == 0) { pc = 215U; goto DONE; }
  goto T_215;
T_215:
  ID4_STEP();
  if (--cycles == 0) { pc = 216U; goto DONE; }
  goto T_216;
T_216:
  ID4_STEP();
  if (--cycles == 0) { pc = 217U; goto DONE; }
  goto T_217;
T_217:
  ID4_STEP();
  if (--cycles == 0) { pc = 218U; goto DONE; }
  goto T_218;
T_218:
  ID4_STEP();
  if (--cycles == 0) { pc = 219U; goto DONE; }
  goto T_219;
T_219:
  ID4_STEP();
  if (--cycles == 0) { pc = 220U; goto DONE; }
  goto T_220;
T_220:
  ID4_STEP();
  if (--cycles == 0) { pc = 221U; goto DONE; }
  goto T_221;
T_221:
  ID4_STEP();
  if (--cycles == 0) { pc = 222U; goto DONE; }
  goto T_222;
T_222:
  ID4_STEP();
  if (--cycles == 0) { pc = 223U; goto DONE; }
  goto T_223;
T_223:
  ID4_STEP();
  if (--cycles == 0) { pc = 224U; goto DONE; }
  goto T_224;
T_224:
  ID4_STEP();
  if (--cycles == 0) { pc = 225U; goto DONE; }
  goto T_225;
T_225:
  ID4_STEP();
  if (--cycles == 0) { pc = 226U; goto DONE; }
  goto T_226;
T_226:
  ID4_STEP();
  if (--cycles == 0) { pc = 227U; goto DONE; }
  goto T_227;
T_227:
  ID4_STEP();
  if (--cycles == 0) { pc = 228U; goto DONE; }
  goto T_228;
T_228:
  ID4_STEP();
  if (--cycles == 0) { pc = 229U; goto DONE; }
  goto T_229;
T_229:
  ID4_STEP();
  if (--cycles == 0) { pc = 230U; goto DONE; }
  goto T_230;
T_230:
  ID4_STEP();
  if (--cycles == 0) { pc = 231U; goto DONE; }
  goto T_231;
T_231:
  ID4_STEP();
  if (--cycles == 0) { pc = 232U; goto DONE; }
  goto T_232;
T_232:
  ID4_STEP();
  if (--cycles == 0) { pc = 233U; goto DONE; }
  goto T_233;
T_233:
  ID4_STEP();
  if (--cycles == 0) { pc = 234U; goto DONE; }
  goto T_234;
T_234:
  ID4_STEP();
  if (--cycles == 0) { pc = 235U; goto DONE; }
  goto T_235;
T_235:
  ID4_STEP();
  if (--cycles == 0) { pc = 236U; goto DONE; }
  goto T_236;
T_236:
  ID4_STEP();
  if (--cycles == 0) { pc = 237U; goto DONE; }
  goto T_237;
T_237:
  ID4_STEP();
  if (--cycles == 0) { pc = 238U; goto DONE; }
  goto T_238;
T_238:
  ID4_STEP();
  if (--cycles == 0) { pc = 239U; goto DONE; }
  goto T_239;
T_239:
  ID4_STEP();
  if (--cycles == 0) { pc = 240U; goto DONE; }
  goto T_240;
T_240:
  ID4_STEP();
  if (--cycles == 0) { pc = 241U; goto DONE; }
  goto T_241;
T_241:
  ID4_STEP();
  if (--cycles == 0) { pc = 242U; goto DONE; }
  goto T_242;
T_242:
  ID4_STEP();
  if (--cycles == 0) { pc = 243U; goto DONE; }
  goto T_243;
T_243:
  ID4_STEP();
  if (--cycles == 0) { pc = 244U; goto DONE; }
  goto T_244;
T_244:
  ID4_STEP();
  if (--cycles == 0) { pc = 245U; goto DONE; }
  goto T_245;
T_245:
  ID4_STEP();
  if (--cycles == 0) { pc = 246U; goto DONE; }
  goto T_246;
T_246:
  ID4_STEP();
  if (--cycles == 0) { pc = 247U; goto DONE; }
  goto T_247;
T_247:
  ID4_STEP();
  if (--cycles == 0) { pc = 248U; goto DONE; }
  goto T_248;
T_248:
  ID4_STEP();
  if (--cycles == 0) { pc = 249U; goto DONE; }
  goto T_249;
T_249:
  ID4_STEP();
  if (--cycles == 0) { pc = 250U; goto DONE; }
  goto T_250;
T_250:
  ID4_STEP();
  if (--cycles == 0) { pc = 251U; goto DONE; }
  goto T_251;
T_251:
  ID4_STEP();
  if (--cycles == 0) { pc = 252U; goto DONE; }
  goto T_252;
T_252:
  ID4_STEP();
  if (--cycles == 0) { pc = 253U; goto DONE; }
  goto T_253;
T_253:
  ID4_STEP();
  if (--cycles == 0) { pc = 254U; goto DONE; }
  goto T_254;
T_254:
  ID4_STEP();
  if (--cycles == 0) { pc = 255U; goto DONE; }
  goto T_255;
T_255:
  ID4_STEP();
  if (--cycles == 0) { pc = 0U; goto DONE; }
  goto T_0;
DONE:
  st->ram = ram;
  st->regs = (uint16_t)(r0 | (r1 << 4) | (r2 << 8) | (r3 << 12));
  st->pc = (uint8_t)pc;
  st->flags = (uint8_t)f;
}
