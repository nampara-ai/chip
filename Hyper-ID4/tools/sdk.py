import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from tools import atlas
from tools.check_source import scan

ROOT = atlas.ROOT
ARCHIVE = "Hyper-ID4-SDK.zip"
PREFIX = "Hyper-ID4/"
INVENTORY_SHA256 = "bac2f7a0fd4640cbf0c7ce9ff6a1be7db7c1f99920eb03c6685fa163ce86f422"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def members():
    if digest(atlas.INVENTORY.read_bytes()) != INVENTORY_SHA256:
        raise ValueError("Review the SDK inventory and its expected SHA-256")
    paths = sorted([*atlas.inventory(), "sdk/Parts.md", "sdk/catalog.json"])
    for name in paths:
        path = ROOT / name
        if path.resolve() != path or not path.is_file():
            raise ValueError(f"Invalid SDK input {name}")
    return paths


def manifest():
    return "".join(f"{digest((ROOT/name).read_bytes())}  {name}\n" for name in members()).encode()


def check():
    atlas.main([], quiet=True)
    scan()
    checksums = ROOT / "SHA256SUMS"
    if checksums.is_symlink() or checksums.read_bytes() != manifest():
        raise ValueError("Stale SHA256SUMS. Run make sdk-refresh.")


def verify(target=ROOT / ARCHIVE):
    check()
    paths = sorted([*members(), "SHA256SUMS"])
    with ZipFile(target) as archive:
        if archive.namelist() != [PREFIX + path for path in paths]:
            raise ValueError("Incorrect SDK membership or order")
        for name in paths:
            record = archive.getinfo(PREFIX + name)
            if record.external_attr >> 16 != 0o100644 or archive.read(record) != (ROOT / name).read_bytes():
                raise ValueError(f"SDK mismatch in {name}")
    return dict(file=target.name, files=len(paths), bytes=target.stat().st_size,
                sha256=digest(target.read_bytes()))


def package():
    check()
    dest = ROOT / "build"
    dest.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=dest) as tmp:
        output = Path(tmp) / ARCHIVE
        with ZipFile(output, "w") as z:
            for name in sorted([*members(), "SHA256SUMS"]):
                entry = ZipInfo(PREFIX + name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, (ROOT / name).read_bytes(), ZIP_DEFLATED, compresslevel=9)
        result = verify(output)
        output.replace(dest / ARCHIVE)
    return result


def main():
    p = argparse.ArgumentParser(description="Package or check the standalone Hyper-ID4 SDK.")
    group = p.add_mutually_exclusive_group()
    group.add_argument("--verify", nargs="?", const=ROOT / ARCHIVE, type=Path)
    group.add_argument("--manifest", action="store_true")
    args = p.parse_args()
    if args.manifest:
        path = ROOT / "SHA256SUMS"
        if path.is_symlink():
            raise ValueError("Refusing a linked manifest")
        path.write_bytes(manifest())
    else:
        print(json.dumps(verify(args.verify) if args.verify else package()))


if __name__ == "__main__":
    main()
