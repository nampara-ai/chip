import json
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent


def selector():
    root = APP.parent / "challenger"
    prices = json.loads((root / "prices.json").read_text(encoding="utf-8"))
    features = (root / "features.js").read_text(encoding="utf-8")
    code = (root / "selector.js").read_text(encoding="utf-8")
    return """const ClockSelection=(()=>{
  const prices=%s;
  const extractor={exports:{}},selector={exports:{}};
  ((module)=>{
%s
  })(extractor);
  const dependencies={
    "../../dispatch/web/compiler.js":ID4,
    "../../projection/web/projection.js":Projection,
    "../web/weighted.js":Weighted,
    "./features.js":extractor.exports,
    "./prices.json":prices
  };
  ((module,require)=>{
%s
  })(selector,name=>{
    if(!Object.hasOwn(dependencies,name))throw Error("Unsupported selector dependency");
    return dependencies[name];
  });
  return {compile:selector.exports.compile,cap:prices.cap};
})();
""" % (json.dumps(prices, allow_nan=False, separators=(",", ":")), features, code)


def bundle():
    html = (APP / "index.html").read_text(encoding="utf-8")
    for path in ("style.css", "../../dispatch/web/compiler.js", "../../projection/web/projection.js",
                 "../web/costs.js", "../web/weighted.js", "oracle.js", "view.js"):
        content = (APP / path).read_text(encoding="utf-8")
        tag, old = ("style", f'<link rel="stylesheet" href="{path}">') if path.endswith(".css") else (
            "script", f'<script src="{path}"></script>')
        if html.count(old) != 1 or f"</{tag}" in content.lower():
            raise ValueError(path)
        html = html.replace(old, f"<{tag}>\n{content}</{tag}>")
    wrapper = selector()
    target = '<script id="selector"></script>'
    if html.count(target) != 1 or "</script" in wrapper.lower():
        raise ValueError("selector")
    return html.replace(target, f"<script>\n{wrapper}</script>")


if __name__ == "__main__":
    Path(sys.argv[1]).write_bytes(bundle().encode("utf-8"))
