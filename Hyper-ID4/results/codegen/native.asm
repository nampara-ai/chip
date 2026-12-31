
native.so:     file format elf64-x86-64


Disassembly of section .init:

Disassembly of section .plt:

Disassembly of section .plt.got:

Disassembly of section .text:

0000000000004100 <region_9>:
    4100:	push   rbx
    4101:	mov    r8,rdi
    4104:	mov    rax,rsi
    4107:	mov    r10,QWORD PTR [rdi]
    410a:	movzx  r11d,BYTE PTR [rdi+0xb]
    410f:	mov    edx,r10d
    4112:	shr    r11b,0x3
    4116:	cs nop WORD PTR [rax+rax*1+0x0]
    4120:	mov    ecx,edx
    4122:	lea    esi,[rdx+rdx*1]
    4125:	mov    edi,edx
    4127:	sub    rax,0x3b
    412b:	sar    ecx,0x1f
    412e:	and    ecx,0x400007
    4134:	xor    esi,ecx
    4136:	mov    edx,esi
    4138:	cmp    rax,0x3a
    413c:	ja     4120 <region_9+0x20>
    413e:	mov    esi,edi
    4140:	mov    ecx,edi
    4142:	movabs rbx,0xffffffff00000000
    414c:	mov    r9d,edi
    414f:	shr    ecx,0x1f
    4152:	and    r10,rbx
    4155:	shr    esi,0x2
    4158:	and    r9d,0x1
    415c:	and    esi,0x1
    415f:	or     r10,rdx
    4162:	mov    edx,ecx
    4164:	shr    edi,1
    4166:	mov    QWORD PTR [r8],r10
    4169:	xor    edx,r9d
    416c:	mov    r10d,esi
    416f:	and    edi,0x1
    4172:	shl    r10,0x3
    4176:	add    rdx,rdx
    4179:	xor    edi,ecx
    417b:	pop    rbx
    417c:	or     rdx,r10
    417f:	mov    r10d,ecx
    4182:	or     rdx,r10
    4185:	mov    r10d,edi
    4188:	shl    r10,0x2
    418c:	or     rdx,r10
    418f:	lea    r10d,[rcx+rcx*1]
    4193:	or     ecx,r9d
    4196:	or     dx,0x4710
    419b:	or     ecx,esi
    419d:	mov    WORD PTR [r8+0x8],dx
    41a2:	lea    edx,[r11*8+0x0]
    41aa:	or     ecx,edi
    41ac:	and    edx,0x8
    41af:	xor    ecx,0x1
    41b2:	or     edx,r10d
    41b5:	lea    r10d,[rsi*4+0x0]
    41bd:	or     edx,r10d
    41c0:	or     edx,ecx
    41c2:	mov    BYTE PTR [r8+0xb],dl
    41c6:	ret

Disassembly of section .fini:
