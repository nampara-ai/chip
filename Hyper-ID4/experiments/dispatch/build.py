import sys
from pathlib import Path

web = Path(__file__).resolve().parent / "web"
html = (web / "index.html").read_text(encoding="utf-8")
for name in ("style.css", "compiler.js", "model.js", "view.js"):
    source = (web / name).read_text(encoding="utf-8")
    tag = "style" if name.endswith(".css") else "script"
    marker = f'<link rel="stylesheet" href="{name}">' if tag == "style" else f'<script src="{name}"></script>'
    if html.count(marker) != 1 or f"</{tag}" in source.lower():
        raise ValueError(name)
    html = html.replace(marker, f"<{tag}>\n{source}</{tag}>")
if ' src="' in html or ' href="http' in html:
    raise ValueError("External reference")
Path(sys.argv[1]).write_bytes(html.encode("utf-8"))
