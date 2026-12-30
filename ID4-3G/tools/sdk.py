import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE = 'Virtual-Chip-7-SDK.zip'
ORIGINAL = '3c5a50325ace2fe442cc96a14acdd27430ef5ab091a2a14ccded2b10ec2c6894'


def inventory():
    index = 'sdk/catalog.json'
    names = sorted([*json.loads((ROOT/index).read_bytes())['source_sha256'],index,'sdk/Parts.md'])
    if hashlib.sha256(json.dumps(names).encode()).hexdigest()!='02113833595c8f9a66c6869c96c02f39c290da175b84921234906b93b24ece4e':
        raise ValueError('SDK inventory')
    return names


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
    with ZipFile(target,'w') as archive:
        for path in inventory():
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
