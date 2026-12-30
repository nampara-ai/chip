import base64
import json
from pathlib import Path
from verify.id4 import cases


def build():
    names = ['All opcodes','Branch flags','Address wrap','SRAM writes','Fibonacci','Full memory bank']
    programs = [('Addition','97 A4 11',3),('Store and reload','9F C0 90 B0 A4 F0',6)]
    programs.extend((title,image.hex(' ').upper(),cycles) for title,(_,image,cycles) in zip(names,cases(),strict=True))
    module = Path('build/id4.wasm').read_bytes()
    template = Path('web/id4.html').read_text()
    if not module.startswith(b'\x00asm') or template.count('@CODE@')!=1 or template.count('@EXAMPLES@')!=1:
        raise ValueError('Web assembly or template')
    html = template.replace('@EXAMPLES@',json.dumps(programs)).replace('@CODE@',base64.b64encode(module).decode('ascii'))
    Path('Virtual-Chip-7.html').write_bytes(html.encode())


if __name__=='__main__':
    build()
