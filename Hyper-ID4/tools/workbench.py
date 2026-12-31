import argparse
import json
from pathlib import Path

from sdk import ISA, assemble, decode


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "Hyper-ID4.html"
DEMOS = (
    ("counter12", "12-bit counter", 53, "At cycle 53 the counter has carried into R1. The count in R2, R1, R0 is 010 hex."),
    ("add", "Add 7 + 7", 3, "Three instructions leave E in R0. The signed result raises V and N."),
    ("fib", "Fibonacci", 27, "Watch RAM[0]. Stores at cycles 7, 12, 17, 22 and 27 write 1, 1, 2, 3 and 5."),
    ("lfsr32", "32-bit shift register", 68, "Nine setup cycles seed RAM with 2. One 59-cycle round advances it to 4."),
    ("ram64", "64-bit RAM counter", 87, "The low RAM digit wraps after sixteen increments. RAM[1] receives the carry."),
    ("counter32", "32-bit RAM counter", 87, "The low eight RAM cells hold the counter. Look for 10 hex after 87 cycles."),
    ("mix32", "32-bit counter with mix", 215, "RAM[8] holds a four-bit mix. RAM[0] through RAM[7] hold the counter."),
    ("borrow64", "64-bit RAM countdown", 97, "Inspect a full borrow across all sixteen RAM cells."),
    ("borrow44", "44-bit RAM countdown", 67, "RAM[3] through RAM[13] form the countdown. Check that adjacent digits survive."),
    ("c12_down", "12-bit countdown", 9, "The first subtraction from zero propagates through R0, R1 and R2."),
    ("timer", "Mixed-radix timer", 64, "Check the digits that roll to five and those that roll to nine."),
    ("shift8", "8-bit shift and feedback", 128, "Two low RAM digits drive the next traversal. Watch how carry changes its cost."),
    ("slew", "Arithmetic branches", 96, "Follow the zero and carry exits while the first three registers evolve."),
    ("fork16", "Four-register branch", 100, "All four registers participate in this weighted state graph."),
    ("hist32", "32-bit histogram", 160, "RAM[0] through RAM[7] advance the word. Watch a selected bin in RAM[8] through RAM[10]."),
    ("ripple32", "Conditional ripple", 160, "Check which high RAM digits receive stores as bits propagate."),
    ("classify32", "Bit classification", 160, "Inspect the conditional stores near the end of the loop."),
    ("scan32", "Variable-length scan", 160, "Inspect the short backward branches at the end of the image."),
)


CORE = r"""'use strict';
function hex(n, width=1) {
  return n.toString(16).toUpperCase().padStart(width, '0');
}
function packed(cells) {
  return cells.slice().reverse().map(n => hex(n)).join('');
}
function parseROM(text) {
  const bytes = text.replace(/\s/g, '');
  if (!bytes.length || bytes.length > 512) throw Error('Enter 1 to 256 bytes.');
  if (/[^a-fA-F0-9]/.test(bytes)) throw Error('Use hexadecimal digits and spaces only.');
  if (bytes.length % 2) throw Error('Complete the last byte with a second hex digit.');
  return bytes.match(/../g).map(pair => parseInt(pair, 16));
}
function fresh() {
  return {pc:0, reg:[0,0,0,0], flags:0, ram:Array(16).fill(0), cycles:0};
}
function step(s, byte) {
  const op = byte >> 4, x = byte & 15, src = x & 3;
  const dst = op === 11 ? 0 : x >> 2;
  const a = s.reg[dst], b = s.reg[src], f = s.flags;
  let v = 0, delta = 1;
  switch (op) {
    case 1:
      v = a + b;
      s.flags = (v > 15 ? 2 : 0) | (~(a ^ b) & (a ^ v) & 8);
      break;
    case 2:
      v = a - b;
      s.flags = (a >= b ? 2 : 0) | ((a ^ b) & (a ^ v) & 8);
      break;
    case 3: v = a & b; break;
    case 4: v = a | b; break;
    case 5: v = a ^ b; break;
    case 6: v = ~a; break;
    case 7: v = a << 1; s.flags = (f & 8) | ((a & 8) >> 2); break;
    case 8: v = a >> 1; s.flags = (f & 8) | ((a & 1) << 1); break;
    case 9: s.reg[0] = x; break;
    case 10: s.reg[dst] = b; break;
    case 11: v = s.ram[x]; break;
    case 12: s.ram[x] = s.reg[0]; break;
    case 13: case 14: case 15:
      if (op === 15 || (op === 13 ? f & 1 : f & 2)) delta = x < 8 ? x : x - 16;
      break;
  }
  if ((op >= 1 && op <= 8) || op === 11) {
    v &= 15;
    s.reg[dst] = v;
    s.flags = (s.flags & 10) | ((v & 8) >> 1) | (v === 0 ? 1 : 0);
  }
  s.pc = (s.pc + delta) & 255;
  s.cycles++;
}
"""


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Hyper-ID4 · ROM workbench</title>
<style>
:root{--ink:#173332;--quiet:#526966;--line:#d1dcd6;--paper:#f3f6f2;--green:#006751;--mint:#dcf3e9;--gold:#83400c;--mono:ui-monospace,"SFMono-Regular",Consolas,"Liberation Mono",monospace;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.47 system-ui,sans-serif}
main{max-width:1140px;margin:auto;padding:0 28px 28px}
header,.line,.group,.actions,.strip,.title{display:flex;align-items:center;gap:12px}
header,.line,.strip{justify-content:space-between}
header{padding:23px 0 20px}
.title svg{color:var(--green);flex:none}
h1,h2,p,dl,dd{margin:0}
h1{font-weight:680;font-size:27px;letter-spacing:-1.2px;line-height:1.15}
h1 span{font:15px var(--mono);color:var(--green);letter-spacing:0;white-space:nowrap}
h2{font-weight:640;font-size:17px;letter-spacing:-.35px}
small,.note,dt,footer,label{font-size:13px;color:var(--quiet)}
#status{font:13px var(--mono);border:1px solid #bdcdc6;border-radius:20px;background:white;padding:7px 13px;white-space:nowrap}
#status:before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#138068;margin-right:7px}
#status[data-dirty]:before{background:#c86a1c}
button,input,select,textarea,.upload{border:1px solid #b5c8c1;border-radius:7px;background:white;color:var(--ink);font:inherit;padding:9px 12px;min-width:0;max-width:100%;min-height:42px}
button,select,.upload{cursor:pointer}
button,.upload{font-weight:600;font-size:14px;white-space:nowrap}
button:hover,select:hover,.upload:hover{background:#eef6f1}
button:disabled,select:disabled,input:disabled,.upload:has(input:disabled){opacity:.55;cursor:default}
:focus-visible,.upload:focus-within{outline:3px solid #cf7518;outline-offset:3px}
.strip{background:#123b37;color:white;padding:18px 20px;flex-wrap:wrap;border-radius:12px;gap:18px 24px}
.strip dl{display:grid;grid-template-columns:1.1fr .6fr 1.2fr;gap:18px;flex:auto}
.strip dt,.strip label{color:#c7e1d9}
.strip dd{font:21px var(--mono);margin-top:4px;overflow-wrap:anywhere}
#next{color:#94ebc4}
.actions{gap:8px;flex-wrap:wrap}
.actions label{display:flex;align-items:center;gap:10px}
.actions input{width:120px;font:16px var(--mono)}
.actions button{flex:auto}
#run{background:#8ee3bc;border-color:#8ee3bc;color:#103c32}
#run:hover{background:#b1f0d3}
#reset{color:white;background:transparent;border-color:#72968e}
#reset:hover{background:#27504c}
.grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:16px;align-items:start;margin-top:16px}
.card{background:white;border:1px solid var(--line);border-radius:12px;padding:20px;min-width:0}
#demos{flex:auto;font-size:15px}
#source{font:15px/1.55 var(--mono);width:100%;margin-top:6px;background:#f7faf8;display:block;resize:vertical;min-height:84px}
.group{gap:8px;flex-wrap:wrap;margin-top:12px}
#choose{position:absolute;clip-path:inset(50%);width:1px;height:1px;padding:0;min-height:0}
#apply{background:var(--green);color:white;border-color:var(--green)}
#apply:hover{background:#005443}
.note{margin:9px 0 14px}
#message{color:#933407;overflow-wrap:anywhere;font-weight:550}
#message:not(:empty){background:#fff1dc;padding:10px 14px;border-radius:7px;margin-top:12px}
hr{margin:18px 0;border:0;border-top:1px solid var(--line)}
.bank{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
.bank div{background:#eff5f1;border-radius:7px;padding:9px 12px}
.bank dd{font:24px var(--mono);margin-top:4px}
.flags div{background:#f6f7f4}
.flags dd{font-size:18px}
.flags .on{color:var(--green);background:var(--mint)}
.flags .on dt{color:var(--green)}
#ram{grid-template-columns:repeat(8,minmax(0,1fr));text-align:center;gap:5px}
#ram div{padding:7px 1px}
#ram dt{font:12px var(--mono)}
#ram dd{font-size:18px}
.bank .changed{box-shadow:inset 0 -3px #ba621d}
.packed{font:14px var(--mono);color:var(--quiet)}
.key{font-size:12px;color:var(--gold);border-bottom:3px solid #ba621d}
#operation{background:#e9f5ef;border-radius:7px;padding:11px 13px;margin-top:15px;font-size:14px}
#operation strong{font:600 14px var(--mono);color:var(--green)}
#operation p{margin-top:4px}
.scroll{max-height:252px;overflow:auto;margin-top:10px;scrollbar-gutter:stable}
table{border-collapse:collapse;width:100%;white-space:nowrap;font:14px var(--mono);text-align:left}
th,td{padding:7px 8px;border-bottom:1px solid #e5ece8}
th{position:sticky;top:0;z-index:1;font:500 13px system-ui;color:var(--quiet);background:white}
#listing .pad{color:var(--quiet)}
#listing [aria-current]{background:var(--mint);color:var(--green);font-weight:700}
#listing [aria-current] td:first-child{box-shadow:inset 3px 0 var(--green)}
#history{margin-top:16px}
#history .scroll{max-height:none}
#history table{font-size:13px}
#history tbody tr:first-child{color:var(--green);font-weight:600}
#history td:last-child{text-align:right}
#history th:last-child{text-align:right}
footer{padding:16px 2px 0}
[hidden]{display:none!important}
@media(max-width:920px){
  .strip dl,.actions{flex-basis:100%}
  .actions label{flex:1}
  .actions input{flex:auto;min-width:102px}
  .grid{grid-template-columns:1fr 1.28fr}
  .card{padding:16px}
  .bank div{padding:8px}
}
@media(max-width:760px){
  main{padding:0 14px 22px}
  header{padding:18px 0}
  .title svg{display:none}
  h1{font-size:24px}
  .grid{grid-template-columns:1fr;gap:12px;margin-top:12px}
  #machine{grid-row:1}
  .strip{padding:15px;gap:14px}
  .strip dl{gap:10px}
  .strip dd{font-size:17px}
  #status{font-size:12px;padding:6px 9px}
  .actions button{font-size:14px;padding:7px}
  .actions label{min-width:0;gap:6px}
  .actions input{width:92px;min-width:72px;padding:7px}
  .actions{gap:6px}
  .line{flex-wrap:wrap;gap:7px}
  .flags dt{font-size:12px}
  .bank{gap:5px}
  .bank dd{font-size:20px}
  .flags dd{font-size:17px}
  #history{margin-top:12px}
  hr{margin:15px 0}
}
@media(max-width:440px){
  .actions label{flex-basis:100%}
  .strip dl{grid-template-columns:1fr .5fr 1.4fr}
  .strip dd{font-size:16px}
  .flags dt span{display:none}
  .group button,.upload{padding:7px 9px}
  #source,select#demos{font-size:16px}
}
</style>
</head>
<body>
<main>
<header>
  <div class="title">
    <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
      <rect x="8" y="8" width="32" height="32" rx="5"/>
      <path d="M14 2v6m10-6v6m10-6v6M14 40v6m10-6v6m10-6v6M2 14h6m-6 10h6m-6 10h6M40 14h6m-6 10h6m-6 10h6M14 29h6V19h9v10h6"/>
    </svg>
    <div><h1>Hyper-ID4 <span>v3.8</span></h1><small>Offline ROM workbench</small></div>
  </div>
  <div id="status" role="status">Ready</div>
</header>
<div class="strip">
  <dl>
    <div><dt>Cycles</dt><dd id="cycles">0</dd></div>
    <div><dt>PC · hex</dt><dd id="pc">00</dd></div>
    <div><dt>Next instruction</dt><dd id="next"></dd></div>
  </dl>
  <div class="actions">
    <label>Count <input id="count" type="text" inputmode="numeric" value="53" aria-label="Cycles to run, 1 to 10000000"></label>
    <button id="run" type="button">Run</button>
    <button id="single" type="button">Step</button>
    <button id="reset" type="button">Reset</button>
  </div>
</div>
<p id="message" role="alert"></p>
<div class="grid">
  <section class="card" id="program">
    <div class="line"><h2>Program</h2><small id="size"></small></div>
    <div class="group">
      <select id="demos" aria-label="Example ROM"></select>
      <label class="upload">Open ROM<input id="choose" type="file"></label>
    </div>
    <p class="note" id="tip"></p>
    <label for="source">Hex bytes · 1 to 256 bytes</label>
    <textarea id="source" rows="3" spellcheck="false" autocorrect="off" autocomplete="off" autocapitalize="characters"></textarea>
    <div class="group">
      <button id="apply" type="button">Load bytes</button>
      <button id="undo" type="button">Discard edits</button>
      <button id="save" type="button">Save ROM</button>
    </div>
    <hr>
    <div class="line"><h2>ROM listing</h2><small>PC and byte in hex</small></div>
    <div class="scroll" id="listing" role="region" aria-label="ROM listing" tabindex="0">
      <table>
        <thead><tr><th>PC</th><th>Byte</th><th>Instruction</th><th>Target</th></tr></thead>
        <tbody id="instructions"></tbody>
      </table>
    </div>
    <p class="note">The highlighted row executes next. Unused addresses contain zero. Branch targets use the current PC.</p>
  </section>
  <section class="card" id="machine">
    <div class="line"><h2>Registers</h2><span class="packed" id="regs"></span></div>
    <dl class="bank" id="registers"></dl>
    <hr>
    <div class="line"><h2>Flags</h2><span class="key">Changed since last update</span></div>
    <dl class="bank flags" id="flags"></dl>
    <hr>
    <div class="line"><h2>RAM</h2><span class="packed" id="memory"></span></div>
    <dl class="bank" id="ram"></dl>
    <div id="operation"><strong id="op"></strong><p id="effect"></p></div>
    <p class="note">Each digit holds four bits. The packed words show the highest address on the left and address zero on the right.</p>
  </section>
</div>
<section class="card" id="history">
  <div class="line"><h2>Recent instructions</h2><small>Newest first · results in hex</small></div>
  <p class="note" id="empty">Choose Step for one instruction or Run for the selected count.</p>
  <div class="scroll" role="region" aria-label="Recent execution" tabindex="0" id="trace" hidden>
    <table>
      <thead><tr><th>Cycle</th><th>PC</th><th>Byte</th><th>Instruction</th><th>Next PC</th><th>Registers</th><th>Flags</th><th>RAM</th></tr></thead>
      <tbody id="recent"></tbody>
    </table>
  </div>
</section>
<footer>JavaScript executes one guest instruction per cycle. Use the SDK for native execution, exact state queries and electrical simulation. The SDK reports native throughput and query latency separately.</footer>
<noscript>Enable JavaScript to run this offline workbench.</noscript>
</main>
<script id="engine">
@@CORE@@
</script>
<script id="interface">
'use strict';
const demos = @@DEMOS@@;
const assembly = @@ASSEMBLY@@;
const effects = @@EFFECTS@@;
const el = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const format = rom => rom.map(x => hex(x, 2)).join(' ');
const limit = 10000000;
let state, image, remaining = 0, edited = false, opening = false, historyRows = [], selected;
function row(parent, values) {
  const tr = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    tr.appendChild(cell);
  }
  parent.appendChild(tr);
  return tr;
}
function setStatus(label) {
  el('status').textContent = label;
  el('status').toggleAttribute('data-dirty', edited);
  const busy = remaining > 0 || opening;
  el('source').disabled = busy;
  for (const id of ['apply','undo']) el(id).disabled = busy || !edited;
  for (const id of ['demos','choose','count','reset','save','single']) el(id).disabled = busy || edited;
  el('run').disabled = opening || edited;
  el('run').textContent = remaining ? 'Pause' : 'Run';
}
function displayBank(id, names, values) {
  const node = el(id);
  if (!node.childElementCount) {
    for (const name of names) {
      const entry = document.createElement('div');
      const term = document.createElement('dt');
      const [letter, detail] = name.split(' ');
      term.textContent = letter;
      if (detail) {
        const span = document.createElement('span');
        span.textContent = ' ' + detail;
        term.appendChild(span);
        term.setAttribute('aria-label', detail);
      }
      entry.append(term, document.createElement('dd'));
      node.appendChild(entry);
    }
  }
  for (const [i, value] of values.entries()) {
    const entry = node.children[i], field = entry.lastElementChild;
    const display = hex(value);
    entry.classList.toggle('changed', state.cycles > 0 && field.textContent !== display);
    entry.classList.toggle('on', id === 'flags' && value === 1);
    field.textContent = display;
  }
}
function show() {
  el('cycles').textContent = number(state.cycles);
  el('pc').textContent = hex(state.pc, 2);
  const byte = image[state.pc] ?? 0;
  el('next').textContent = assembly[byte];
  el('op').textContent = hex(byte, 2) + '   ' + assembly[byte];
  el('effect').textContent = effects[byte >> 4];
  el('regs').textContent = packed(state.reg);
  el('memory').textContent = packed(state.ram);
  displayBank('registers', ['R0','R1','R2','R3'], state.reg);
  displayBank('flags', ['Z Zero','C Carry','N Negative','V Overflow'], [0,1,2,3].map(i => (state.flags >> i) & 1));
  displayBank('ram', Array.from({length:16}, (_,i) => hex(i)), state.ram);
  const current = el('instructions').children[state.pc];
  if (selected) selected.removeAttribute('aria-current');
  selected = current;
  selected.setAttribute('aria-current', 'step');
  const area = el('listing');
  const rect = current.getBoundingClientRect(), bounds = area.getBoundingClientRect();
  if (rect.top < bounds.top + 34 || rect.bottom > bounds.bottom) {
    area.scrollTop += rect.top - bounds.top - area.clientHeight / 2;
  }
  el('empty').hidden = historyRows.length !== 0;
  el('trace').hidden = !historyRows.length;
  el('recent').replaceChildren();
  for (const record of historyRows) row(el('recent'), record);
}
function reset() {
  state = fresh();
  historyRows = [];
  el('message').textContent = '';
  show();
  setStatus(edited ? 'Edited' : 'Ready');
}
function load(rom, count, tip, id) {
  if (!rom.length || rom.length > 256) throw Error('Choose a binary ROM of 1 to 256 bytes.');
  image = rom;
  edited = false;
  el('source').value = format(image);
  el('count').value = String(count);
  el('size').textContent = image.length + (image.length === 1 ? ' byte' : ' bytes');
  el('tip').textContent = tip;
  el('demos').value = id;
  const list = el('instructions');
  list.replaceChildren();
  for (let pc = 0; pc < 256; pc++) {
    const b = image[pc] ?? 0, x = b & 15;
    const target = b >= 208 ? hex((pc + (x >= 8 ? x-16 : x)) & 255, 2) : '';
    const line = row(list, [hex(pc,2),hex(b,2),assembly[b],target]);
    if (pc >= image.length) line.className = 'pad';
  }
  el('listing').scrollTop = 0;
  reset();
}
function demo(id) {
  const {rom,count,tip} = demos[id];
  load(rom, count, tip, id);
}
function custom(rom) {
  load(rom, rom.length, 'Use Step to inspect individual bytes. Run adds the selected count to the current cycle.', 'custom');
}
function advance(n) {
  for (let i = 0; i < n; i++) {
    const pc = state.pc, b = image[pc] ?? 0;
    step(state, b);
    if (n-i <= 8) {
      historyRows.unshift([number(state.cycles), hex(pc,2), hex(b,2), assembly[b], hex(state.pc,2),
                           packed(state.reg), hex(state.flags), packed(state.ram)]);
      if (historyRows.length > 8) historyRows.pop();
    }
  }
  show();
}
let frame = 0;
function batch() {
  const n = Math.min(remaining, 50000);
  remaining -= n;
  advance(n);
  if (remaining) frame = requestAnimationFrame(batch);
  else setStatus('Ready');
}
function play() {
  if (edited || opening) return;
  el('message').textContent = '';
  if (remaining) {
    cancelAnimationFrame(frame);
    el('count').value = String(remaining);
    remaining = 0;
    setStatus('Paused');
    return;
  }
  const raw = el('count').value.trim();
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < 1 || n > limit) {
    el('message').textContent = 'Choose a whole count from 1 to 10,000,000.';
    el('count').focus();
    return;
  }
  if (!Number.isSafeInteger(state.cycles + n)) {
    el('message').textContent = 'Reset before exceeding the exact integer range.';
    return;
  }
  remaining = n;
  setStatus('Running');
  batch();
}
for (const [id, item] of Object.entries(demos)) el('demos').add(new Option(item.name, id));
const customOption = new Option('Custom ROM', 'custom');
customOption.disabled = true;
el('demos').add(customOption);
el('demos').onchange = e => demo(e.target.value);
el('source').oninput = () => {
  edited = el('source').value !== format(image);
  el('message').textContent = '';
  setStatus(edited ? 'Edited' : 'Ready');
};
el('apply').onclick = () => {
  try { custom(parseROM(el('source').value)); }
  catch (e) { el('message').textContent = e.message; }
};
el('undo').onclick = () => {
  el('source').value = format(image);
  el('message').textContent = '';
  edited = false;
  setStatus('Ready');
};
el('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(image)]));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hyper-id4.rom';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
el('choose').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  opening = true;
  setStatus('Loading');
  try {
    if (!file.size || file.size > 256) throw Error('Choose a binary ROM of 1 to 256 bytes.');
    custom(Array.from(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    el('message').textContent = error.message;
  } finally {
    e.target.value = '';
    opening = false;
    setStatus(edited ? 'Edited' : 'Ready');
  }
};
el('run').onclick = play;
el('count').onkeydown = e => { if (e.key === 'Enter') play(); };
el('single').onclick = () => {
  if (!Number.isSafeInteger(state.cycles + 1)) {
    el('message').textContent = 'Reset before exceeding the exact integer range.';
    return;
  }
  el('message').textContent = '';
  advance(1);
  setStatus('Ready');
};
el('reset').onclick = reset;
demo('counter12');
</script>
</body>
</html>
"""


def render():
    examples = ROOT / "examples"
    roms = ROOT / "roms"
    published = json.loads((ROOT / "tests/weighted.json").read_text())
    binary = {path.stem: path.read_bytes() for path in roms.glob("*.rom")}
    images = {key: bytes.fromhex(raw) for key, raw in published.items()}
    for key, data in binary.items():
        if key in images and data != images[key]:
            raise ValueError(f"Disagreement between binary and published image {key}")
        images[key] = data
    images["add"] = assemble((examples / "add.asm").read_text(encoding="utf-8"))
    demos = {}
    for key, name, count, tip in DEMOS:
        data = images[key]
        if not 1 <= len(data) <= 256:
            raise ValueError(key)
        demos[key] = dict(name=name, count=count, tip=tip, rom=list(data))
    if set(demos) != set(images) or len(demos) != len(DEMOS):
        raise ValueError("Workbench ROM inventory")
    page = PAGE.replace("@@CORE@@", CORE)
    for marker, data in (
        ("@@DEMOS@@", demos),
        ("@@ASSEMBLY@@", [decode(byte) for byte in range(256)]),
        ("@@EFFECTS@@", [ins.effect for ins in ISA]),
    ):
        page = page.replace(marker, json.dumps(data, separators=(",", ":")).replace("<", r"\u003c"))
    return page.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description="Build or check the offline Hyper-ID4 workbench.")
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    data = render()
    if args.refresh:
        OUTPUT.write_bytes(data)
    if not OUTPUT.exists() or OUTPUT.read_bytes() != data:
        raise SystemExit("Workbench has changed. Run python3 -B -m tools.workbench --refresh")
    print(f"{OUTPUT.name} checked, {len(DEMOS)} programs, {len(data):,} bytes")


if __name__ == "__main__":
    main()
