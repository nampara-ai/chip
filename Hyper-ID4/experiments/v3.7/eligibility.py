from pathlib import Path
import subprocess
import tempfile
import shutil
import json
from freeze import BASE,HERE,verify

def main():
    verify()
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)
        for name in ['include','layer4']:
            shutil.copytree(BASE/name,path/name)
        header=path/'layer4/stream.h'
        text=header.read_text().splitlines()
        header.write_text("\n".join(s.replace('return false;',f'{{if(!why)why={i}; return false;}}') for i,s in enumerate(text,1))+"\n")
        probe=path/'probe.c'
        probe.write_text(r'''
static unsigned why;
#include "layer4/jit_compiler.c"

int main(int argc,char **argv){
    if(argc!=3)return 1;
    unsigned head=atoi(argv[1]);
    Id4Rom r={0};
    unsigned len=strlen(argv[2])/2;
    if(len>256 || head>255)return 2;
    for(unsigned i=0;i<len;++i)if(sscanf(argv[2]+2*i,"%2hhx",r.bytes+i)!=1)return 3;
    int candidate=0;
    for(int i=0;i<256;++i){
        uint8_t op=r.bytes[i];
        if(op>=0xd0 && (op&8) && branch_to(i,op)==head)candidate=1;
    }
    Flow g;Wiring w;Stream s={0};
    int lower=compile_flow(&g,&r,head,&w);
    int cert=lower && stream_certify(&s,&g,&w,&r,head);
    printf("%d %d %d %u %u\n",candidate,lower,cert,s.width,why);
}
''')
        subprocess.run(['gcc','-O2','-std=c17',probe,'-ldl','-o',path/'check'],check=True)
        for name in ('unseen','variants','domain'):
            for row in json.loads((HERE/(name+'.json')).read_text()):
                cmd=[path/'check',str(row['head']),row['hex']]
                target,lower,cert,width,line=map(int,subprocess.check_output(cmd).split())
                print(json.dumps(dict(name=row['name'],head=row['head'],target=target,lower=lower,
                    certificate=cert,projected=width,line=line,detail=text[line-1].strip() if line else '')))
    verify()

if __name__=='__main__':main()
