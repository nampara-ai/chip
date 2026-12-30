from pathlib import Path
import os,sys,subprocess

def run(image,cycles,*args,root=Path('build'),log=None):
    for key,value in zip(args,args[1:]):
        if key=='--csv':
            out=Path(value)
            if out.resolve()==Path(image).resolve() or out.exists() and out.samefile(image):
                raise ValueError('output aliases ROM')
    read,write=os.pipe()
    with os.fdopen(read,'rb') as rd,os.fdopen(write,'wb') as wr:
        feeder=subprocess.Popen([root/'cpu_feeder',image,str(cycles)],stdin=rd,stdout=subprocess.PIPE)
        rd.close()
        try:
            with feeder.stdout,subprocess.Popen([root/'cpu_mna','--pipe',*args],stdin=feeder.stdout,stdout=wr,stderr=log) as engine:
                wr.close()
                feeder.stdout.close()
                return engine.wait() or feeder.wait()
        finally:
            if feeder.poll() is None:
                feeder.kill()
                feeder.wait()

if __name__=='__main__':
    if len(sys.argv)<3:raise SystemExit(64)
    raise SystemExit(run(*sys.argv[1:]))
