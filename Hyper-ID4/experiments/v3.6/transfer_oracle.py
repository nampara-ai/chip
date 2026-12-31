import json
import subprocess
from freeze import BASE, HERE
from transfer_capture import DEFAULT, CASES, TARGET
from predictions import require

STOPS = [TARGET+d for d in (-7,-1,0,1,7)]


def scalar(work):
    exe = work/"oracle"
    subprocess.run(["gcc","-O3","-march=native","-Wall","-Wextra","-Wpedantic","-Werror",
                    "-std=c17","-I.","-fwhole-program",str(HERE/"transfer_ref.c"),"-o",str(exe)],
                   cwd=BASE,check=True)
    source = "".join(row["hex"]+"\n" for row in CASES)
    lines = subprocess.check_output([exe,*map(str,STOPS)],input=source,text=True,timeout=180).splitlines()
    require(lines.pop(0)=="calibration 1048576" and len(lines)==len(CASES)*len(STOPS),"oracle length")
    output = {}
    for case in CASES:
        values = []
        for n in STOPS:
            t,pc,regs,flags,ram = map(int,lines.pop(0).split())
            require(n==t,"oracle order")
            values.append([pc,regs,flags,ram])
        output[case["name"]] = values
    return output


if __name__ == "__main__":
    print(json.dumps(scalar(DEFAULT)))
