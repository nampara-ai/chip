import json
from dataclasses import dataclass
from pathlib import Path
from types import MappingProxyType
from typing import Callable
from blocks.core import Circuit as Topology
from blocks import arithmetic as a, datapath as d, logic as l, control as k
from . import memory as m, routing as r, timing as t, logic as v
from .network import Circuit as C


@dataclass(frozen=True)
class Part:
    family: str
    bench: str
    build: Callable

    def __call__(self,c,*args,**kwargs):
        return self.build(c,*args,**kwargs)


def unique(items):
    obj = dict(items)
    if len(obj)!=len(items):raise ValueError('Duplicate SDK key')
    return obj


def library():
    scopes = {mod.__name__:mod for mod in (a,d,l,k,m,r,t,v)}
    scopes.update({cls.__module__+'.Circuit':cls for cls in (Topology,C)})
    path = Path(__file__).resolve().parents[1]/'sdk/catalog.json'
    data = json.loads(path.read_bytes(),object_pairs_hook=unique)
    parts = {}
    for key,spec in data['parts'].items():
        scope,name = spec['builder'].rsplit('.',1)
        if name.startswith('_') or not key.isidentifier():raise ValueError(key)
        fn = getattr(scopes[scope],name)
        if not callable(fn) or fn.__module__+'.'+fn.__qualname__!=spec['builder']:raise ValueError(key)
        parts[key] = Part(spec['family'],spec['bench'],fn)
    return MappingProxyType(parts)


kit = library()
