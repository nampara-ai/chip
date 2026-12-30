from tests.id4 import parse
import subprocess


def main():
    if not __debug__:raise RuntimeError('assertions disabled')
    image=bytes.fromhex('9F C0 90 B0')
    for mode in ('--matched','--nominal'):
        args=['--rom','-','--cycles','4',mode]
        first,second=(subprocess.run(['build/'+exe,*args],input=image,capture_output=True,check=True)
                      for exe in ('cpu_mna','cpu_parallel'))
        parse(first.stderr,image,4)
        assert first.stderr==second.stderr and first.stdout==second.stdout
        print(mode,len(first.stdout),flush=True)


if __name__=='__main__':main()
