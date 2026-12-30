import csv
import io
import json
import subprocess
import tempfile
import unittest
from fractions import Fraction as Q
from pathlib import Path
from . import Circuit,kit,lock,check,simulate,source,stimulus,TICK,ticks
from .backend import compile_c,emit
from .compat import processor
from .memory import cases
from .physics import CORE,DT,RISE_TICK,VM,geometry,v7


class SDK(unittest.TestCase):
    def test_index_width(self):
        c = Circuit('wide')
        c.bus(32767-len(c.nodes))
        self.assertIn('int16_t head[]',emit(c))
        c.node()
        self.assertIn('int head[]',emit(c))

    def test_geometry(self):
        c = Circuit('devices')
        sizes = [(p,w,1) for p in (1,-1) for w in range(1,16)]
        sizes += [(p,Q(7,3),Q(2,5)) for p in (1,-1)]
        for p,w,l in sizes:
            kit['nmos' if p>0 else 'pmos'](c,c.node(),c.hi,c.lo,w,l)
        for matched in True,False:
            e = c.equations(matched)
            for model,(p,w,l) in zip(e.devices,sizes,strict=True):
                expected = v7(p,w,matched) if l==1 else geometry(p,w,l,matched)
                self.assertEqual(model.device,expected)

    def test_inputs(self):
        c = Circuit('inputs')
        d = c.input('d')
        c.seed(d,VM)
        c.input('bus',2)
        c.test({'bus':2},{})
        c.analog({'d':Q(2,5)},{})
        c.test({'bus':3},{})
        self.assertEqual([x for _,x,_ in c.samples],[[VM,0,1],[Q(2,5),0,1],[Q(2,5),1,1]])
        for k in -1,4,1.1:
            self.assertRaises(ValueError,c.test,{'bus':k},{})
        for val in [0],[1,2,3],[0,float('nan')]:
            self.assertRaises(ValueError,c.analog,{'bus':val},{})
        self.assertRaises(ValueError,c.input,'late')
        self.assertRaises(ValueError,c.analog,{},dict(missing=1))
        for t in 0,-1,TICK/2:
            self.assertRaises(ValueError,ticks,t)

    def test_passive(self):
        c = Circuit('rc')
        x = c.node()
        c.cap(x,c.lo,1)
        c.resistor(x,c.hi,1000)
        c.output('tap',x)
        for _ in range(20):
            c.test({},{},TICK)
        for k,y in enumerate(simulate(c),1):
            self.assertAlmostEqual(y['tap'][0],1-(3/4)**k,delta=1e-13)

    def test_split(self):
        c = Circuit('split')
        c.output('tap',c.input('x'))
        for level in 1,0:
            for _ in range(25):
                c.test({'x':level},{},TICK)
        for i,y in enumerate(simulate(c),1):
            self.assertAlmostEqual(y['tap'][0],min(i,50-i)/25,delta=1e-15)

    def test_feedback(self):
        c = Circuit('composed')
        a,b,cin = c.input('a',4),c.input('b',4),c.input('cin')
        s,carry = kit['ripple_adder'](c,a,b,cin)
        y = kit['alu_bypass'](c,s,a,c.input('bypass'))
        q = kit['temporary_register'](c,y,c.input('load'),c.input('clk'),c.input('reset'))
        c.output('saved',q)
        c.output('carry',carry)
        saved = 0
        for i in range(12):
            x,z,k = 11*i%16,(3*i+5)%16,i&1
            direct,enable = int(i%3==1),int(i%4!=2)
            total = x+z+k
            if i and enable:
                saved = x if direct else total%16
            c.test(dict(a=x,b=z,cin=k,bypass=direct,load=enable,clk=0,reset=int(i==0)),{})
            c.test(dict(clk=1),dict(saved=saved,carry=total>>4))
        lock(c)
        for m in True,False:
            self.assertEqual(check(c,m)['checks'],60)

    def test_export(self):
        c = Circuit('export')
        x = c.input('clk')
        c.output('out',kit['inverter'](c,x))
        for v in (0,1,0,1,0):
            c.test({'clk':v},{'out':v^1})
        lock(c)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp).resolve()/'export.c'
            path.write_text(source(c))
            exe = compile_c(None,tmp,path)
            result = subprocess.run([exe,'--trace'],input=stimulus(c),text=True,capture_output=True,check=True)
            rows = list(csv.DictReader(io.StringIO(result.stdout)))
            self.assertEqual(len(rows),2237)
            self.assertEqual(json.loads(result.stderr)['ticks'],len(rows))
            for i,row in enumerate(rows,1):
                self.assertEqual(int(row['step']),i)
                self.assertAlmostEqual(float(row[x+'_V']),float(CORE.at((i-RISE_TICK)*DT)),delta=1e-15)
                self.assertLessEqual(float(row['kcl_A']),5e-13)
            for feed in ('','0 0','1 nan','1','-1 1','0'*30+'11'):
                self.assertNotEqual(subprocess.run([exe],input=feed,text=True,capture_output=True).returncode,0)

    def test_masks(self):
        c = processor()
        for m in True,False:
            z = c.equations(m).evaluate(c.seeds)
            self.assertEqual(z.dissipation,0)
            self.assertFalse(any(z.current))

    def test_memory_cycles(self):
        cycles = dict(sram_scratchpad_16x4=40,dynamic_register_3t=36,dram_1t1c=12,mask_rom_8x8=12,prom_fuse_8x8=12)
        found = {c.name:sum(ticks(t) for t,*_ in c.samples) for c in cases() if c.name in cycles}
        self.assertEqual(found,{k:v*1000 for k,v in cycles.items()})


if __name__=='__main__':
    unittest.main()
