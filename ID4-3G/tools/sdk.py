import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE = 'Virtual-Chip-7-SDK.zip'
ORIGINAL = '3c5a50325ace2fe442cc96a14acdd27430ef5ab091a2a14ccded2b10ec2c6894'


def inventory():
    groups = {
        'ledger':'__init__ __main__ audit backend benches catalog compat formal identities logic memory memory_test network physics physics_test routing sdk_test timing transient',
        'blocks':'__init__ arithmetic control core datapath ideal logic storage',
        'verify':'__init__ boolean id4',
        'tests':'__init__ fanout id4 id4_parallel id4_web locked refine switch_id4 wire',
        'tools':'__init__ atlas harvard id4 id4_web order sdk'
    }
    names = [f'{folder}/{module}.py' for folder,spec in groups.items() for module in spec.split()]
    names.extend('ledger/driver.c ledger/probe.c ledger/replay.c cpu_bus.h wire_proto.h feeder.c transistor.c cpu_feeder.c cpu_mna.c fanout.c locked.c web/id4.c web/id4.html device/ideal.h circuits/id4.h src/args.h src/nodal.h src/locked.h tests/nodal.c tests/refine.c Makefile Virtual-Chip-7.html'.split())
    names.extend(['sdk/catalog.json','sdk/Parts.md','sdk/README.md'])
    if len(names)!=71 or len(set(names))!=len(names):
        raise ValueError(len(names))
    return sorted(names)


def package():
    if not __package__:
        import sys
        sys.path.insert(0,str(ROOT))
    from tools.atlas import main
    main([],quiet=True)
    directory = ROOT/'build'
    directory.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=directory) as tmp:
        target = Path(tmp)/ARCHIVE
        result = assemble(target)
        target.replace(directory/ARCHIVE)
        return result


def assemble(target):
    paths = inventory()
    with ZipFile(target,'w') as archive:
        for path in paths:
            info = ZipInfo('ID4-3G/'+path)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info,(ROOT/path).read_bytes(),ZIP_DEFLATED,compresslevel=9)
    return verify(target)


def verify(target=ROOT/ARCHIVE):
    paths = inventory()
    with ZipFile(target) as archive:
        if archive.namelist()!=['ID4-3G/'+p for p in paths]:raise ValueError('SDK inventory')
        for path in paths:
            if archive.read('ID4-3G/'+path)!=(ROOT/path).read_bytes():
                raise ValueError(path)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    return dict(file=ARCHIVE,files=len(paths),bytes=target.stat().st_size,sha256=digest,archived_match=digest==ORIGINAL)


if __name__=='__main__':
    print(json.dumps(package()))
