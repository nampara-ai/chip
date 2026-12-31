LDI 1
MOV R3, R0
LDI 0
low: ADD R0, R3
JZ middle
JMP low
middle: ADD R1, R3
JZ high
JMP low
high: ADD R2, R3
JMP low
