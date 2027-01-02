"use strict";
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const {compile}=require("../lift/compile.js");
const src=readFileSync(require.resolve("../outside/check.js"),"utf8");
assert.equal(createHash("sha256").update(src).digest("hex"),"ee2ac435e3d0ee3c9324b91545307581bd82fbd6d9e93d1cd87cebbd018bcc32");
const data=require("../evidence/outside.json");
const generate=new Function("key","createHash",'"use strict";\n'+src.slice(src.indexOf("const seq="),src.indexOf("function step("))+"return generate")(data.key,createHash);
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a/gcd(a,b)*b;
const rows=[];
for(const rec of data.rows){
  const {spec,start,first,D}=generate(rec.i),p=compile(spec),law=p.feedback(start);
  assert.equal(law.proof().type,"Lift");
  let head=0n,period=1n;
  for(const local of law.info().local){
    assert.equal(local.type,"Finite");
    const {head:h,period:L,a,r}=local;
    const stable=h+4n*BigInt(a)*L;
    if(stable>head)head=stable;
    period=lcm(period,BigInt(r)*(local.a===0&&local.ops===0?1n:16n)*L);
  }
  const step=BigInt(D),offset=BigInt(first);
  const limit=head<=offset?0n:(head-offset+step-1n)/step;
  const bound=lcm(step,period)/step;
  for(const [a,b] of rec.cycles){
    assert(BigInt(a)<=limit);
    assert.equal(bound%BigInt(b),0n);
  }
  rows.push([rec.i,...rec.receiver.slice(1),limit,bound,...rec.cycles.flat()]);
}
console.log("# Independent period check\n");
console.log("This post-trial audit compares the binary proof against the literal interpreter’s first recurrence at regular samples. Exclude the increasing totals from the recurrence key and retain all clock, digit and selector state. Each local clock has a proven lead h and period L. Finite guarantees eventual repetition by h + 4aL, with return interval 16rL. An empty schedule with identity derivative can use L. Take the maximum lead and least common multiple of the intervals across nodes. Starting with the first tie, round the lead up to the next sample. Align the common return interval to the sampling clock by least common multiple. The literal lead must lie within the resulting bound and the first literal period must divide the return interval in samples. Both checks cover each start and its single-bit edit. The table shows a and r for the receiver. The other columns count samples.\n");
console.log("| ID | a | r | Lead bound | Period multiple | Lead | Period | Edited lead | Edited period |");
console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
for(const r of rows)console.log("| "+r.join(" | ")+" |");
