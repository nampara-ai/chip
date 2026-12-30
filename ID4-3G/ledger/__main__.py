import argparse
import json
from dataclasses import asdict
from . import kit,source,stimulus,check
from .benches import cases
from .compat import processor


def main():
    parser = argparse.ArgumentParser(prog='python -m ledger')
    parser.add_argument('action',nargs='?',default='catalog',choices=('catalog','proof','test','emit','model','vectors','check'))
    parser.add_argument('name',nargs='?')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--matched',dest='matched',action='store_true',default=True)
    mode.add_argument('--nominal',dest='matched',action='store_false')
    args = parser.parse_args()
    def report(data):
        print(json.dumps(data,default=str,sort_keys=True))
    if args.action in ('catalog','proof','test'):
        if args.name is not None:
            parser.error('unexpected circuit')
        if args.action=='catalog':
            for name,part in kit.items():
                print(name,part.family,part.bench,sep='\t')
        elif args.action=='proof':
            from . import identities,audit,formal,memory_test
            identities.main()
            for module in audit,formal,memory_test:
                report(module.verify())
        else:
            from . import transient
            report(transient.verify())
        return
    name = args.name
    if name=='id4':
        if args.action not in ('emit','model'):
            parser.error('id4 supports emit and model')
        c = processor()
    else:
        if name in kit:
            name = kit[name].bench
        c = next((x for x in cases() if x.name==name),None)
        if c is None:
            parser.error('unknown circuit or component')
    if args.action=='model':
        report(asdict(c.equations(args.matched)))
    elif args.action=='emit':
        print(source(c,cpu=name=='id4'),end='')
    elif args.action=='vectors':
        print(stimulus(c),end='')
    else:
        report(check(c,args.matched))


if __name__=='__main__':
    main()
