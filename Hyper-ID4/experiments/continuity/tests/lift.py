import json,os,sys,subprocess
from pathlib import Path

build=Path(sys.argv[1])
programs=json.loads(Path("../../tests/weighted.json").read_text())
expected=json.loads(Path("oracle/expected.json").read_text())
checked=0
for key in ("counter12","hist32","ripple32"):
    program=bytes.fromhex(programs[key]).ljust(256,b"\0")
    payload=program+b"0 0 0 0 0 1:"+str(2**80+1).encode()
    rows=[]
    for binary in ("lift","audit"):
        result=subprocess.check_output([build/binary],input=payload,timeout=120,
                                       env=dict(os.environ,ASAN_OPTIONS="detect_leaks=0"))
        rows.append(result)
        values=list(map(int,result.split()))
        pc,regs,flags,ram,origin,period,rem,tail,calls,steps=values
        if ([pc,regs,flags,str(ram)]!=expected[key][1] or period<=0 or
                rem!=(2**80+1-origin)%period or tail>rem or calls<2 or steps<origin):
            raise ValueError((key,binary,"witness"))
        checked+=1
    if rows[0]!=rows[1]:
        raise ValueError("different worker certificates")
print("Native worker fixtures passed",checked)
