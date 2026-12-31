import sys
from pathlib import Path

app = Path(__file__).resolve().parent
web = app.parents[1] / "dispatch/web"
projection = app.parent / "web/projection.js"


def read(path):
    return path.read_text(encoding="utf-8")


def edit(text, changes):
    for old, new in changes:
        if text.count(old) != 1:
            raise ValueError(old)
        text = text.replace(old, new)
    return text


def embed(tag, text):
    if f"</{tag}" in text.lower():
        raise ValueError(tag)
    return f"<{tag}>\n{text}</{tag}>"


def bundle():
    model = edit(read(web / "model.js"), [
        ('typeof module!=="undefined"?require("./compiler.js"):ID4', "Projection"),
        ('mode:"dense",steps:0', 'mode:"dense",compiled:0,projection:null,probes:0,splits:0,steps:0'),
        ('plan=compile(devices,wires,"auto");', 'plan=compile(devices,wires,this.policy);'),
        ('w.mode=q.work.mode;', '''w.mode=q.work.mode;
        w.compiled+=q.work.compiled;
        w.probes+=q.work.probes||0;
        if(q.work.compiled){
          w.projection=plan.info().projection;
          w.splits=q.work.groups;
        }'''),
        ('      this.beat+=beats;', '''      const info=plan.info();
      this.work.builds=info.builds;
      this.work.reuses=info.reuses;
      this.work.reason=info.reason;
      this.beat+=beats;'''),
        ('  Railway.board=board;', read(app / "diagnostics.js") + '  Railway.board=board;'),
    ])
    view = edit(read(web / "view.js"), [
        ('"cedar-basin-v1"', '"cedar-basin-projection-v1"'),
        ('const modeNames={', 'const modeNames={project:"Projection",'),
        ('function inspector(){', 'function inspector(){\n if(state.work.projection)explainKey(state.work.projection);'),
        ('metric("metrics","Groups"', 'metric("metrics","Private groups"'),
        (' metric("extra","Mode changes",work.switches);', ''' metric("extra","Mode changes",work.switches);
 metric("extra","Projection groups",work.splits);
 metric("extra","Event probes",work.probes);
 metric("extra","Plan builds",work.builds||0);
 metric("extra","Plan reuses",work.reuses||0);'''),
        ('function render(){', read(app / "panel.js") + 'function render(){'),
        (' metric("extra","Executed steps",work.steps);', ''' renderPlan(work);
 metric("extra","Explicit steps",work.steps);
 metric("extra","Compiled steps",work.compiled);
 metric("extra","Guest steps",work.clocks*state.stations.length);'''),
        ('Executed and folded steps count work across all eight CPUs. Executed steps include replays.",',
         '''Explicit steps include replays. Compiled and folded steps count the guest instructions they cover across all CPUs.",
 "Auto chooses a plan. Projection asks for larger steps when possible. Dispatch uses the earlier execution engine. You can switch engines at the current beat.",
 "At each projected step the live bits form the key for repeat detection. Fixed bits stay constant at step boundaries. The final steps recover scratch values. Program counters (PCs) advance by a regular stride.",
 "Private groups come from the current network. Projection groups count the last compiled split. Event probes flag a possible public stop and return control to the earlier engine.",
 "Check an exact clock compares the selected engine with direct execution. The check starts here and assumes the current settings stay fixed.",'''),
    ])
    html = edit(read(web / "index.html"), [
        ('<title>Dispatch · Cedar Basin</title>', '<title>Dispatch · Projection</title>'),
        ('<span class="chip">Hyper-ID4</span>', '<span class="chip">Hyper-ID4 · Projection</span>'),
        ('  </section>\n  <aside>', read(app / "panel.html") + '  </section>\n  <aside>'),
        ('<link rel="stylesheet" href="style.css">', embed("style", read(web / "style.css") + read(app / "panel.css"))),
        ('<script src="compiler.js"></script>', embed("script", read(web / "compiler.js")) +
         "\n" + embed("script", read(projection))),
        ('<script src="model.js"></script>', embed("script", model)),
        ('<script src="view.js"></script>', embed("script", view)),
    ])
    if ' src="' in html or ' href="http' in html:
        raise ValueError("External reference")
    return html.encode("utf-8")


if __name__ == "__main__":
    Path(sys.argv[1]).write_bytes(bundle())
