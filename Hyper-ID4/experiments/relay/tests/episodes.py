from pathlib import Path

p=Path(__file__).resolve().parents[2]/"steward/bench/race.js"
x=p.read_text()
if x.count('require("../web/steward.js")')!=1:
    raise ValueError("unexpected driver")
x=x.replace('require("../web/steward.js")','require("../../experiments/relay/web/relay.js")')
print(x.replace('require("../../weave/','require("../../experiments/weave/'),end="")
