from tests.id4 import parse
from pathlib import Path
import subprocess,tempfile


def main():
    if not __debug__:raise RuntimeError('assertions disabled')
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'test.rom'
        image=bytes.fromhex('9F C0 90 B0')
        path.write_bytes(image)
        for mode in ('--matched','--nominal'):
            args=['--rom',path,'--cycles','4',mode]
            first=subprocess.run(['build/cpu_mna',*args],capture_output=True,check=True)
            second=subprocess.run(['build/cpu_parallel',*args],capture_output=True,check=True)
            parse(first.stderr,image,4)
            assert first.stderr==second.stderr and first.stdout==second.stdout
            print(mode,len(first.stdout),flush=True)


if __name__=='__main__':main()
