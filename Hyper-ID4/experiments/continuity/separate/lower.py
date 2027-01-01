from pathlib import Path
import re


BUILD=Path(__file__).resolve().parents[3]/"build/continuity/separate"
ROM=BUILD/"nested.rom"


def constants(source):
    pattern=r"volatile\s+uint8_t\s+(\w+)\s*=\s*(0|[1-9][0-9]*)\s*;\s*while\s*\(\s*\1--\s*>\s*0\s*\)\s*\{"
    pairs=re.findall(pattern,source)
    if not 1<=len(pairs)<=8 or len(set(x for x,_ in pairs))!=len(pairs):
        raise ValueError("invalid loop nest")
    body=re.sub(r"\s+","",re.sub(pattern,"",source))
    expected="#include<stdint.h>intmain(void){"+"}"*len(pairs)+"return0;}"
    if body!=expected:
        raise ValueError("unexpected program")
    return [int(n) for _,n in pairs]


def branch(distance,conditional=False):
    if not -8<=distance<=7:
        raise ValueError(distance)
    return (224 if conditional else 240)|(distance&15)


def lower(bounds):
    if not 1<=len(bounds)<=8 or any(not 0<=x<256 for x in bounds):
        raise ValueError("expected 1..8 byte constants")
    rom=bytearray([145,164])
    for depth,n in enumerate(bounds):
        low=2*(len(bounds)-1-depth)
        rom.extend([144+(n&15),branch(2),branch(-8) if depth else branch(0),192+low,144+(n>>4),193+low,
                    176+low,33,192+low,branch(2),branch(-8),branch(6,True),branch(2),branch(-7),
                    177+low,33,193+low,branch(2,True),branch(-8) if depth else branch(0)])
    rom.append(branch(-6))
    return bytes(rom)


def account(bounds):
    calls=1
    ticks=2
    rows=[]
    for depth,n in enumerate(bounds):
        positive=calls*n
        tests=positive+calls
        high=calls*(1+n//16)
        cycles=5*calls+6*tests+4*high
        if depth:
            cycles+=4*calls
        if depth==len(bounds)-1:
            cycles+=2*positive
        rows.append(dict(bound=n,initializations=calls,underflows=calls,bodies=positive,tests=tests,high=high,ticks=cycles))
        ticks+=cycles
        calls=positive
    return dict(cycles=ticks,rows=rows,halt=2+18)


if __name__=="__main__":
    import json
    source=Path("nested.c").read_text()
    values=constants(source)
    program=lower(values)
    print(json.dumps(account(values)))
    BUILD.mkdir(parents=True,exist_ok=True)
    ROM.write_bytes(program)
