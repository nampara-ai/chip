from pathlib import Path
import json,os,subprocess,shutil,shlex,tempfile

here=Path(__file__).resolve().parent
root=here.parents[1]
tests=json.loads((root/'tests/weighted.json').read_bytes())
cases=[(k,2,tests[k]) for k in ['ripple32','scan32','classify32']]
archived=json.loads((here.parent/'v3.7/unseen.json').read_bytes())
cases.extend((archived[j]['name'],3,archived[j]['hex']) for j in [0,1,12,19])
flags=['-fsanitize=address,undefined','-fno-sanitize-recover=all','-fno-omit-frame-pointer','-O1','-g']
gcc=shutil.which('gcc')
with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)
    exe=p/'fallback'
    subprocess.run([gcc,'-std=c17','-I.','-Wall','-Wextra','-Wpedantic','-Werror','-no-pie',*flags,here/'fallback.c','layer4/jit_compiler.c','-ldl','-o',exe],check=True,cwd=root)
    for fail in (0,1):
        wrapper=p/'gcc'
        extra=['-include',str(here/'refuse.h')] if fail else []
        wrapper.write_text('#!/bin/sh\nexec '+shlex.quote(gcc)+' "$@" '+shlex.join(flags+extra)+'\n')
        wrapper.chmod(0o700)
        env=dict(os.environ,PATH=tmp+os.pathsep+os.environ['PATH'],ASAN_OPTIONS='detect_leaks=0:halt_on_error=1',UBSAN_OPTIONS='halt_on_error=1')
        for name,kind,code in cases:
            subprocess.run([exe,str(kind),str(fail),code],cwd=root,check=True,env=env,timeout=90)
            print(name,'allocation denied' if fail else 'normal',3,flush=True)
