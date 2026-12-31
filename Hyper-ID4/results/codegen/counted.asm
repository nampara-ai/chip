
counted.so:     file format elf64-x86-64


Disassembly of section .init:

Disassembly of section .plt:

Disassembly of section .plt.got:

Disassembly of section .text:

0000000000004100 <region_9>:
    4100:	push   rbx
    4101:	mov    r11,QWORD PTR [rip+0xded0]
    4108:	mov    r8,rdi
    410b:	mov    rax,rsi
    410e:	mov    r10,QWORD PTR [rip+0xdeb3]
    4115:	mov    r9,QWORD PTR [rdi]
    4118:	movzx  ebx,BYTE PTR [rdi+0xb]
    411c:	mov    edx,r9d
    411f:	shr    bl,0x3
    4122:	nop    WORD PTR [rax+rax*1+0x0]
    4128:	mov    ecx,edx
    412a:	lea    edi,[rdx+rdx*1]
    412d:	mov    esi,edx
    412f:	sub    rax,0x3b
    4133:	sar    ecx,0x1f
    4136:	and    ecx,0x400007
    413c:	xor    edi,ecx
    413e:	mov    edx,edi
    4140:	mov    rcx,QWORD PTR [r11]
    4143:	inc    rcx
    4146:	mov    QWORD PTR [r11],rcx
    4149:	mov    rcx,QWORD PTR [r10]
    414c:	add    rcx,0x3b
    4150:	mov    QWORD PTR [r10],rcx
    4153:	cmp    rax,0x3a
    4157:	ja     4128 <region_9+0x28>
    4159:	mov    edi,esi
    415b:	mov    ecx,esi
    415d:	movabs r11,0xffffffff00000000
    4167:	mov    r10d,esi
    416a:	shr    ecx,0x1f
    416d:	shr    edi,0x2
    4170:	and    r9,r11
    4173:	and    r10d,0x1
    4177:	and    edi,0x1
    417a:	or     r9,rdx
    417d:	mov    edx,ecx
    417f:	shr    esi,1
    4181:	mov    QWORD PTR [r8],r9
    4184:	xor    edx,r10d
    4187:	mov    r9d,edi
    418a:	and    esi,0x1
    418d:	shl    r9,0x3
    4191:	add    rdx,rdx
    4194:	xor    esi,ecx
    4196:	or     rdx,r9
    4199:	mov    r9d,ecx
    419c:	or     rdx,r9
    419f:	mov    r9d,esi
    41a2:	shl    r9,0x2
    41a6:	or     rdx,r9
    41a9:	lea    r9d,[rcx+rcx*1]
    41ad:	or     ecx,r10d
    41b0:	or     dx,0x4710
    41b5:	or     ecx,edi
    41b7:	mov    WORD PTR [r8+0x8],dx
    41bc:	lea    edx,[rbx*8+0x0]
    41c3:	or     ecx,esi
    41c5:	pop    rbx
    41c6:	and    edx,0x8
    41c9:	xor    ecx,0x1
    41cc:	or     edx,r9d
    41cf:	lea    r9d,[rdi*4+0x0]
    41d7:	or     edx,r9d
    41da:	or     edx,ecx
    41dc:	mov    BYTE PTR [r8+0xb],dl
    41e0:	ret

Disassembly of section .fini:
