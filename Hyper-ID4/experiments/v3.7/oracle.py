import ctypes as c
import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE=Path(__file__).resolve().parent
BASE=HERE.parents[1]
ORDER=('ripple32','classify32','scan32')
P=2**32-1
LIMIT=2**64-1
FINGERPRINT='08840f01458fdba98b66b8f1515a1b8f6565b854e2190f2a3c4647d58b9cf676'
ZERO=(0,0,0,0)

def require(test,*context):
    if not test:
        raise AssertionError(context)

def published():
    sys.path.insert(0,str(BASE))
    try:
        spec=importlib.util.spec_from_file_location('_clock_fixtures',HERE.parent/'v3.3/workloads.py')
        mod=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return {name:mod.ROMS[name] for name in ORDER}
    finally:
        sys.path.pop(0)

class State(c.Structure):
    _fields_=[('ram',c.c_uint64),('regs',c.c_uint16),('pc',c.c_uint8),('flags',c.c_uint8)]

    @classmethod
    def pack(cls,s):
        pc,regs,flags,ram=s
        result=cls(ram,regs,pc,flags)
        require(result.fields()==tuple(s),'state domain',s)
        return result

    def fields(self):
        return self.pc,self.regs,self.flags,self.ram

class Answer(c.Structure):
    _fields_=[('end',State),('rounds',c.c_uint64),('debit',c.c_uint64)]

def mark_hash(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Oracle:
    def __init__(self,workdir,roms=None):
        workdir=Path(workdir).resolve()
        workdir.mkdir(parents=True,exist_ok=True)
        require(sys.byteorder=='little','this saved hash requires a little endian host')
        official=published()
        self.roms={}
        for name in ORDER:
            data=(official if roms is None else roms)[name]
            raw=bytes.fromhex(data) if isinstance(data,str) else bytes(data)
            require(raw==official[name],'fixture mismatch',name)
            self.roms[name]=raw.ljust(256,b'\0')
        marks=workdir/'marks.bin'
        with tempfile.TemporaryDirectory(dir=workdir) as tmp:
            lib=Path(tmp)/'clockref.so'
            subprocess.run(['gcc','-O3','-march=native','-std=c17','-Wpedantic','-Wall','-Wextra',
                            '-Werror','-fPIC','-shared',HERE/'oracle.c','-o',lib],check=True)
            self.dll=dll=c.CDLL(str(lib))
            u,v=c.c_uint32,c.c_uint64
            ptr=c.POINTER(State)
            dll.check_ref.argtypes=u,u,ptr,c.c_char_p,v,c.POINTER(Answer)
            dll.charge_ref.argtypes=u,u,v
            dll.charge_ref.restype=v
            dll.word_ref.argtypes=(u,)
            dll.word_ref.restype=u
            dll.witness_ref.argtypes=(u,)
            dll.witness_ref.restype=u
            dll.step_ref.argtypes=ptr,c.c_char_p,v
            if not marks.exists():
                fresh=Path(tmp)/'new.bin'
                require(dll.make_marks(os.fsencode(fresh))==1,'incomplete reverse orbit')
                require(mark_hash(fresh)==FINGERPRINT,'unexpected orbit')
                os.replace(fresh,marks)
            require(mark_hash(marks)==FINGERPRINT,'damaged cached marks')
            require(dll.read_marks(os.fsencode(marks))==1,'invalid reverse orbit')

    def check(self,name,n,s=ZERO,t=0):
        require(0<=n<=LIMIT and 0<=t<=P,'domain',n,t)
        before=State.pack(s)
        out=Answer()
        ok=self.dll.check_ref(ORDER.index(name),t,c.byref(before),self.roms[name],n,c.byref(out))
        require(ok==1,'unsupported reference input',name,n,s,t)
        return out.end.fields(),out.rounds,out.debit

    def charge(self,name,r,t=0):
        require(0<=r<=LIMIT and 0<=t<=P,'domain',r,t)
        return self.dll.charge_ref(ORDER.index(name),t,r)

    def word(self,rounds):
        return self.dll.word_ref((-rounds)%P)

    def step(self,name,s,n):
        require(0<=n<=LIMIT,'domain',n)
        before=State.pack(s)
        require(self.dll.step_ref(c.byref(before),self.roms[name],n)==1,'instruction',s,n)
        return before.fields()

    def expected(self,name,n,indexed=True):
        state,whole,spent=self.check(name,n)
        if n<4096+9:
            return state,0,0,0,0
        require(whole>0,'empty return')
        credited=whole-1
        debit=self.charge(name,credited)
        require(debit<spent and self.charge(name,whole)==spent,'clock',name,n)
        edge=credited%P%8192 if indexed or n>=9+2**26 else credited
        return state,credited,debit,edge,debit-self.charge(name,credited-edge)
