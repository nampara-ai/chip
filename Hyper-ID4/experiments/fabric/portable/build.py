import json
from pathlib import Path
import subprocess
import sys

BASE = Path(__file__).resolve().parent
APP = BASE.parent/"app"


def render(binary):
    rom = subprocess.check_output([binary, "--rom"])
    if len(rom) != 256:
        raise ValueError("expected 256 bytes")
    html = (APP/"index.html").read_text()
    css = (APP/"style.css").read_text()
    script = "const timerRom=new Uint8Array("+json.dumps(list(rom), separators=(",", ":"))+");\n"
    script += (BASE/"guest.js").read_text()+"\n"+(APP/"split.js").read_text()
    for key, value in (('<link rel="stylesheet" href="/style.css">', '<style>\n'+css+'</style>'),
                       ('<script defer src="/provider.js"></script>\n', ''),
                       ('<script defer src="/split.js"></script>\n', ''),
                       ('Local session', 'Offline edition'),
                       ('</body>', '<script>\n"use strict";\n'+script+'</script>\n</body>')):
        if html.count(key) != 1:
            raise ValueError(key)
        html = html.replace(key, value)
    if 'fetch(' in html or ' src=' in html:
        raise ValueError("external resource")
    return html


if __name__ == "__main__":
    Path(sys.argv[2]).write_text(render(str(Path(sys.argv[1]).resolve())))
