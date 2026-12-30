from pathlib import Path
import os,sys,subprocess

def run(image,cycles,*args,root=Path('build'),log=None):
    if Path(image).resolve() in [Path(args[i+1]).resolve() for i,v in enumerate(args[:-1]) if v=='--csv']:raise ValueError('output aliases ROM')
    read,write=os.pipe()
    try:
        feeder=subprocess.Popen([root/'cpu_feeder',image,str(cycles)],stdin=read,stdout=subprocess.PIPE)
    except Exception:
        os.close(write)
        raise
    finally:
        os.close(read)
    try:
        try:
            engine=subprocess.Popen([root/'cpu_mna','--pipe',*args],stdin=feeder.stdout,stdout=write,stderr=log)
        finally:
            os.close(write)
            feeder.stdout.close()
        status=engine.wait()
        fed=feeder.wait()
        return status or fed
    finally:
        if feeder.poll() is None:
            feeder.kill()
            feeder.wait()

if __name__=='__main__':
    if len(sys.argv)<3:raise SystemExit(64)
    raise SystemExit(run(*sys.argv[1:]))
