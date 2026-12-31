import json
import os
import random
import re
import shutil
import subprocess
import unittest

from sdk import decode, trace
from tools.workbench import OUTPUT, render


PAGE = OUTPUT.read_text(encoding="utf-8")
ENGINE, INTERFACE = re.findall(r'<script id="\w+">(.*?)</script>', PAGE, re.S)
DEMOS = json.loads(re.search(r"const demos = (.+);", INTERFACE).group(1))


def node(script, data=None):
    p = subprocess.run(["node", "-e", script], input=json.dumps(data), text=True, capture_output=True, timeout=30)
    if p.returncode:
        raise AssertionError(p.stderr)
    return json.loads(p.stdout)


class Workbench(unittest.TestCase):
    def test_generated(self):
        self.assertEqual(OUTPUT.read_bytes(), render())
        self.assertIn("<span>v3.6</span>", PAGE)
        recorded = json.loads((OUTPUT.parent / "tests/weighted.json").read_text())
        self.assertEqual(set(DEMOS), set(recorded) | {"fib", "add"})
        for key, image in recorded.items():
            self.assertEqual(bytes(DEMOS[key]["rom"]), bytes.fromhex(image))
        self.assertNotRegex(PAGE, r'<(?:link|script|img)\b[^>]*(?:href|src)=')
        self.assertNotIn("@@", PAGE)
        names = re.findall(r'\bid="([^"]+)"', PAGE)
        self.assertEqual(len(names), len(set(names)))
        self.assertFalse(set(re.findall(r"el\('([^']+)'\)", INTERFACE)) - set(names))
        self.assertEqual(json.loads(re.search(r"const assembly = (.+);", INTERFACE).group(1)),
                         [decode(i) for i in range(256)])

    @unittest.skipUnless(shutil.which("node"), "Node.js required for JavaScript checks")
    def test_all_encodings(self):
        from importlib.util import module_from_spec, spec_from_file_location
        spec = spec_from_file_location("_browser_reference", OUTPUT.parent / "reference/ID4-3G/verify/id4.py")
        module = module_from_spec(spec)
        spec.loader.exec_module(module)
        rng = random.Random(0x1d432)
        inputs = []
        expected = []
        for byte in range(256):
            for f in range(16):
                cpu = module.CPU()
                cpu.pc = [0, 255, 7, 248][f % 4]
                cpu.flags = f
                cpu.r = [rng.randrange(16) for _ in range(4)]
                cpu.ram = [rng.randrange(16) for _ in range(16)]
                inputs.append([byte, dict(pc=cpu.pc, flags=f, reg=cpu.r.copy(), ram=cpu.ram.copy(), cycles=0)])
                pc, regs, flags, ram = cpu.step(byte)
                expected.append([pc, f"{regs:04X}", flags, f"{ram:016X}", 1])
        received = node(ENGINE + """
const inputs = JSON.parse(require('fs').readFileSync(0, 'utf8'));
console.log(JSON.stringify(inputs.map(([byte, s]) => {
  step(s, byte);
  return [s.pc, packed(s.reg), s.flags, packed(s.ram), s.cycles];
})));
""", inputs)
        self.assertEqual(received, expected)

    @unittest.skipUnless(shutil.which("node"), "Node.js required for JavaScript checks")
    def test_demos(self):
        cases = {key: (item["rom"], 5000) for key, item in DEMOS.items()}
        actual = node(ENGINE + """
const cases = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const result = {};
for (const [id, [data, cycles]] of Object.entries(cases)) {
  const s = fresh();
  result[id] = [];
  for (let i=0; i<cycles; i++) {
    step(s, data[s.pc] ?? 0);
    result[id].push([s.pc, packed(s.reg), s.flags, packed(s.ram)]);
  }
}
console.log(JSON.stringify(result));
""", cases)
        for key, (image, count) in cases.items():
            with self.subTest(rom=key):
                expected = [[s.pc, f"{s.registers:04X}", s.flags, f"{s.ram:016X}"] for s in trace(bytes(image), count)]
                self.assertEqual(actual[key], expected)

    @unittest.skipUnless(shutil.which("node"), "Node.js required for JavaScript checks")
    def test_controls(self):
        shim = """
const assert = require('node:assert/strict');
class Element {
  constructor() {
    this.children=[]; this.textContent=''; this.value=''; this.scrollTop=0; this.clientHeight=252;
    this.classList={toggle(){}};
  }
  add(value){this.appendChild(value)}
  append(...items){this.children.push(...items)}
  appendChild(value){this.append(value)}
  replaceChildren(){this.children=[]}
  get lastElementChild(){return this.children.at(-1)}
  get childElementCount(){return this.children.length}
  setAttribute(k,v){this[k]=v}
  removeAttribute(k){delete this[k]}
  toggleAttribute(k,v){this[k]=v}
  getBoundingClientRect(){return {top:50,bottom:100}}
  focus(){}
}
const ids = JSON.parse(require('fs').readFileSync(0,'utf8'));
const dom = Object.fromEntries(ids.map(id => [id, new Element()]));
const document = {getElementById:id=>dom[id],createElement:()=>new Element()};
const Option = Element;
let pending=null;
function requestAnimationFrame(fn){pending=fn;return 1}
function cancelAnimationFrame(){pending=null}
"""
        checks = """
assert.equal(el('instructions').children.length,256);
assert.equal(el('ram').children.length,16);
const results = {};
for (const id of Object.keys(demos)) {
  el('demos').onchange({target:{value:id}});
  el('run').onclick();
  results[id]=[state.cycles,el('pc').textContent,el('regs').textContent,state.flags,el('memory').textContent];
  assert.equal(el('recent').children.length,Math.min(state.cycles,8));
  assert.equal(el('instructions').children[state.pc]['aria-current'],'step');
}
for (const bad of ['', '1', 'gg', 'FF'.repeat(257)]) {
  el('source').value=bad;
  el('source').oninput();
  el('apply').onclick();
  assert(el('message').textContent);
  assert(el('run').disabled);
  el('undo').onclick();
  assert(!el('run').disabled);
}
el('source').value='9a C0 F0';
el('source').oninput();
el('apply').onclick();
assert.equal(state.cycles,0);
el('single').onclick();
assert.equal(el('regs').textContent,'000A');
el('single').onclick();
assert.equal(el('memory').textContent,'000000000000000A');
el('reset').onclick();
assert.equal(el('memory').textContent,'0000000000000000');
for (const raw of ['0', '1e3', '1.5', '-1', '10000001']) {
  el('count').value=raw;
  el('run').onclick();
  assert.equal(state.cycles,0);
  assert(el('message').textContent);
}
el('count').value='60001';
el('run').onclick();
assert(pending);
el('run').onclick();
assert.equal(pending,null);
assert.equal(el('status').textContent,'Paused');
el('run').onclick();
assert.equal(state.cycles,60001);
assert.equal(state.pc,2);
console.log(JSON.stringify(results));
"""
        actual = node(ENGINE + shim + INTERFACE + checks, re.findall(r'\bid="([^"]+)"', PAGE))
        for key, demo in DEMOS.items():
            last = list(trace(bytes(demo["rom"]), demo["count"]))[-1]
            self.assertEqual(actual[key], [last.cycle, f"{last.pc:02X}", f"{last.registers:04X}", last.flags,
                                           f"{last.ram:016X}"])

    @unittest.skipUnless(os.environ.get("HYPER_ID4_BROWSER"), "Set HYPER_ID4_BROWSER to a Chromium executable")
    def test_browser(self):
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ["HYPER_ID4_BROWSER"])
            try:
                page = browser.new_page(offline=True)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(OUTPUT.as_uri())
                for width in (1280, 768, 390, 320):
                    page.set_viewport_size({"width": width, "height": 900})
                    self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
                    page.locator("#reset").click()
                    page.locator("#run").click()
                    self.assertEqual(page.locator("#regs").text_content(), "1010")
                page.locator("#demos").select_option("lfsr32")
                page.locator("#run").click()
                self.assertEqual(page.locator("#memory").text_content(), "0000000000000004")
                page.locator("#source").fill("97 A4 11")
                page.locator("#apply").click()
                page.locator("#run").click()
                self.assertEqual(page.locator("#regs").text_content(), "007E")
                self.assertFalse(errors)
            finally:
                browser.close()


if __name__ == "__main__":
    unittest.main()
