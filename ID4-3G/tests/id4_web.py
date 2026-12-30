import csv
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright,Error
from tests.id4 import parse


COLUMNS=('clk_V','R0_0_V','IDD_A','kcl_A','gauss_C','heat_W')
METRICS=('vdd_fJ','inputs_fJ','heat_fJ','charge_work_fJ','balance_fJ','data_ready_ps',
         'margin_V','peak_kcl_A','peak_gauss_C','cycle','address')
TIMEOUT=300000


def native(image,n,model):
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)
        rom=path/'program.rom'
        trace=path/'trace.csv'
        rom.write_bytes(image)
        args=['build/cpu_mna','--rom',rom,'--cycles',str(n),'--csv',trace,'--'+model]
        result=subprocess.run(args,check=True,capture_output=True,timeout=TIMEOUT/1000)
        assert not result.stdout
        rows,summary=parse(result.stderr,image,n)
        assert summary['matched']==int(model=='matched')
        with trace.open() as stream:
            last=[]
            for j,row in enumerate(csv.DictReader(stream)):
                assert int(row['step'])==j
                if j>=summary['steps']-1000:last.extend(float(row[k]) for k in COLUMNS)
            assert j+1==summary['steps'] and len(last)==6000
        return rows,last


def check_snapshot(snapshot,row):
    ram=int(row['ram'],16)
    state=row['pc']|(row['registers']<<8)|(row['flags']<<24)
    assert snapshot['state']==[state,ram&0xffffffff,ram>>32,row['instruction']],(snapshot,row)
    stats=snapshot['metrics']
    assert len(stats)==12 and stats[-1]==355+1000*row['cycle']
    for key,value in zip(METRICS,stats[:-1],strict=True):
        assert math.isfinite(value) and math.isclose(value,row[key],rel_tol=8e-14),(key,value,row[key])


def status(page,message):
    page.wait_for_function('s => [s,"Failed"].includes(document.querySelector("#status").textContent.trim())',
                           arg=message,timeout=TIMEOUT)
    assert page.locator('#status').inner_text()==message,page.locator('#warning').inner_text()


def check_display(page,rows,last):
    assert page.locator('#counter').inner_text()=='Cycle '+str(len(rows))
    log=page.locator('#log tr').evaluate_all('rows => rows.map(r => Array.from(r.cells, c => c.textContent))')
    for fields,row in zip(log,reversed(rows),strict=True):
        assert int(fields[0])==row['cycle']
        assert int(fields[1],16)==row['address']
        assert int(fields[2],16)==row['instruction']
        assert int(fields[4],16)==row['pc']
        assert int(''.join(reversed(fields[5:9])),16)==row['registers']
        assert int(fields[9][::-1],2)==row['flags']
        assert abs(float(fields[10])-row['vdd_fJ'])<=.005000001
    memory=page.locator('#ram span').evaluate_all("cells => cells.map(c=>c.lastChild.nodeValue).reverse().join('')")
    assert memory.lower()==rows[-1]['ram']
    with page.expect_download() as pending:
        page.locator('#download').click()
    with pending.value.path().open() as stream:
        data=csv.reader(stream)
        assert next(data)==['time_ps',*COLUMNS]
        for i,line in enumerate(data,1):
            assert float(line[0])==i/3
            assert list(map(float,line[1:]))==last[6*(i-1):6*i]
        assert i==1000


def run(page,image,cycles,model,upload=False):
    rows,last=native(image,cycles,model)
    if upload:
        page.locator('#file').set_input_files(dict(name='program.rom',mimeType='application/octet-stream',buffer=image))
        page.wait_for_function('hex => document.querySelector("#rom").value.replace(/\\s/g,"").toLowerCase() === hex',
                               arg=image.hex())
    else:
        page.locator('#rom').fill(image.hex(' ').upper())
    page.locator('#cycles').fill(str(cycles))
    page.locator('#model').select_option(model)
    page.locator('#run').click()
    status(page,'Complete')
    actual=page.evaluate('''() => {
        const w = window.v7.wasm
        return {state:Array.from(new Uint32Array(w.memory.buffer,w.state(),4)),
                metrics:Array.from(new Float64Array(w.memory.buffer,w.metrics(),12)),
                trace:Array.from(new Float64Array(w.memory.buffer,w.samples(),6000))}
    }''')
    check_snapshot(actual,rows[-1])
    check_display(page,rows,last)
    for i,(a,v) in enumerate(zip(actual['trace'],last,strict=True)):
        assert math.isfinite(a) and a==v,(model,i//6,COLUMNS[i%6],a,v)
    snapshots=page.evaluate('''({program,matched,count}) => {
        const w = window.v7.wasm, states = []
        if (!w.boot(matched)) throw new Error('boot')
        new Uint8Array(w.memory.buffer,w.image(),256).set(program)
        for (let i=0;i<=count;++i) {
            const status = w.tick(1000)
            if (status !== (i === 0 ? 1 : 2)) throw new Error('tick '+i+' status '+status)
            const state=Array.from(new Uint32Array(w.memory.buffer,w.state(),4))
            const metrics=Array.from(new Float64Array(w.memory.buffer,w.metrics(),12))
            if (i) states.push({state,metrics})
            else if (state.some(x=>x!==0)) throw new Error('reset')
        }
        return states
    }''',dict(program=list(image),matched=int(model=='matched'),count=cycles))
    for snapshot,row in zip(snapshots,rows,strict=True):check_snapshot(snapshot,row)
    return dict(model=model,cycles=cycles,upload=upload,samples=len(last)//6,channels=len(COLUMNS))


def launch(p):
    path=shutil.which('chromium')
    if path:
        try:return p.chromium.launch(headless=True,executable_path=path)
        except Error:pass
    return p.chromium.launch(headless=True)


def verify():
    if not __debug__:raise RuntimeError('assertions disabled')
    errors=[]
    runs=[]
    with sync_playwright() as p:
        browser=launch(p)
        try:
            context=browser.new_context(offline=True)
            page=context.new_page()
            page.on('pageerror',lambda exc:errors.append(str(exc)))
            page.on('request',lambda req:errors.append(req.url) if req.url.startswith(('http:','https:')) else None)
            page.goto(Path('Virtual-Chip-7.html').resolve().as_uri())
            page.wait_for_function('() => window.v7 && window.v7.wasm && typeof window.v7.wasm.tick === "function"')
            image=bytes.fromhex('97 A4 11 CF 90 BF')
            for model in ('nominal','matched'):
                runs.append(run(page,image,len(image),model))
            runs.append(run(page,bytes.fromhex('BF A4'),2,'matched',True))
            page.locator('#rom').fill('97 ZZ')
            page.locator('#run').click()
            status(page,'Invalid ROM')
            page.locator('#rom').fill('91')
            for bad in ('0','10001'):
                page.locator('#cycles').fill(bad)
                page.locator('#run').click()
                status(page,'Invalid cycles')
            page.locator('#reset').click()
            status(page,'Ready')
            assert page.locator('#counter').inner_text()=='Cycle 0'
            assert not page.locator('#log tr').count()
            assert page.locator('#download').is_disabled()
            page.locator('#cycles').fill('2')
            page.locator('#rom').fill('91 10')
            rows,last=native(bytes.fromhex('91 10'),2,'matched')
            for row in rows:
                page.locator('#step').click()
                status(page,'Complete')
                snapshot=page.evaluate('''() => {
                    const w = window.v7.wasm
                    return {state:Array.from(new Uint32Array(w.memory.buffer,w.state(),4)),
                            metrics:Array.from(new Float64Array(w.memory.buffer,w.metrics(),12))}
                }''')
                check_snapshot(snapshot,row)
                assert page.locator('#counter').inner_text()=='Cycle '+str(row['cycle'])
            check_display(page,rows,last)
            assert not errors,errors
        finally:
            browser.close()
    return dict(offline=True,invalid_hex=True,invalid_cycles=True,cold_restart=True,csv=True,history=True,step=True,reset=True,runs=runs)


if __name__=='__main__':print(json.dumps(verify()))
