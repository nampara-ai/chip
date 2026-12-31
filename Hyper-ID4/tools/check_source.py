import io
import ast
import re
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from tools.atlas import ROOT, inventory
import tokenize
from html.parser import HTMLParser
from pathlib import Path


class Comment(Exception):
    pass


def fail(text, i, line=1):
    raise Comment(line+text.count('\n',0,i))


def python_source(text):
    for node in ast.walk(ast.parse(text)):
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
            raise Comment(node.lineno)
    for t in tokenize.generate_tokens(io.StringIO(text).readline):
        if t.type == tokenize.COMMENT:
            raise Comment(t.start[0])


def quoted(text, i, template=None):
    quote = text[i]
    i += 1
    while i < len(text):
        if text[i] == quote:
            return i+1
        if text[i] == '\\':
            i += 2
        elif template and text.startswith('${',i):
            i = template(i+2)
        else:
            i += 1
    raise ValueError('unterminated string')


def regexp(text, i):
    start = i
    i += 1
    bracket = False
    while i < len(text) and text[i] not in '\r\n':
        if text[i] == '\\':
            i += 2
            continue
        if text[i] == '/' and not bracket:
            return i+1
        if text[i] == '[':
            bracket = True
        if text[i] == ']':
            bracket = False
        i += 1
    return start+1


WORDS = re.compile(r'[\w$]+')
EXPR = set('return throw case yield void typeof delete instanceof in of new await else do'.split())
HEAD = set('if while with for switch catch'.split())


def source(text, lang='c', line=1):
    js = lang == 'js'
    if lang == 'c' and '\\\n' in text:
        text = text.replace('\\\n','')

    def scan(i=0, embedded=False):
        expect = True
        depth = 0
        pending = False
        parens = []
        while i < len(text):
            c = text[i]
            if c.isspace():
                i += 1
                continue
            if text.startswith('/*',i) or lang!='css' and text.startswith('//',i):
                fail(text,i,line)
            if js and text.startswith('<!--',i):
                fail(text,i,line)
            if c in ('"',"'") or js and c=='`':
                i = quoted(text,i,(lambda start: scan(start,True)) if c=='`' else None)
                expect = False
                continue
            if not js:
                i += 1
                continue
            if c=='/' and expect:
                i = regexp(text,i)
                expect = False
                continue
            token = WORDS.match(text,i)
            if token:
                word = token.group()
                pending = word in HEAD
                expect = word in EXPR
                i = token.end()
                continue
            if c=='(':
                parens.append(pending)
            if c=='{':
                depth += 1
            if c=='}':
                if embedded and not depth:
                    return i+1
                depth -= 1
            if text.startswith(('++','--'),i):
                i += 2
                continue
            pending = False
            expect = parens.pop() if c==')' and parens else c not in ')]}.'
            i += 1
        if embedded:
            raise ValueError('unterminated template expression')
        return i

    scan()


class Markup(HTMLParser):
    def handle_comment(self,data):
        raise Comment(self.getpos()[0])

    def handle_data(self,data):
        if self.lasttag in ('style','script') and self.cdata_elem:
            source(data,'css' if self.lasttag=='style' else 'js',self.getpos()[0])

    def handle_starttag(self,tag,attrs):
        for name, value in attrs:
            if value and name.startswith('on'):
                source(value,'js',self.getpos()[0])
            if value and name=='style':
                source(value,'css',self.getpos()[0])


def markup(text):
    parser = Markup(convert_charrefs=False)
    parser.feed(text)
    parser.close()
    if parser.cdata_elem:
        raise ValueError('unclosed script or style')


def hash_source(text, kind):
    block = None
    for line, s in enumerate(text.splitlines(),1):
        if block is not None and (not s.strip() or len(s)-len(s.lstrip())>block):
            continue
        block = None
        i = 0
        quote = None
        while i < len(s):
            c = s[i]
            if c=='\\' and quote!="'":
                i += 2
                continue
            if quote:
                if c==quote:
                    quote = None
            elif c in ('"',"'") and (kind!='make' or s.startswith('\t')):
                quote = c
            elif c=='#' and (kind in ('make','toml') or not i or s[i-1].isspace()):
                raise Comment(line)
            elif kind=='ini' and c==';' and not s[:i].strip():
                raise Comment(line)
            elif kind=='yaml' and c in ('|','>') and re.fullmatch(r'[+\-\d]*\s*',s[i+1:]):
                block = len(s)-len(s.lstrip())
            i += 1


GROUPS = {
    'python': 'py pyw pyi',
    'c': 'c h cpp hpp cxx hxx cc hh cu cuh java cs go rs swift v vh sv svh m mm scss less',
    'js': 'js cjs mjs jsx ts tsx',
    'css': 'css',
    'html': 'html htm xml svg',
    'assembly': 'asm',
    'shell': 'sh bash zsh fish ps1 cmake',
    'toml': 'toml',
    'ini': 'cfg ini',
    'make': 'mk mak',
    'yaml': 'yaml yml',
}
SUFFIX = {'.'+ext:kind for kind,exts in GROUPS.items() for ext in exts.split()}
NAMES = {'makefile':'make','gnumakefile':'make','dockerfile':'shell','cmakelists.txt':'shell'}


def check(path):
    kind = NAMES.get(path.name.lower(), SUFFIX.get(path.suffix.lower()))
    if not kind:
        return 0
    if path.is_symlink():
        raise ValueError('source symlink')
    if kind=='python':
        with tokenize.open(path) as stream:
            python_source(stream.read())
    else:
        text = path.read_text(encoding='utf-8-sig')
        if kind in ('c','css','js'):
            source(text,kind)
        elif kind=='assembly':
            for line,record in enumerate(text.splitlines(),1):
                if any(mark in record for mark in ("#", ";", "//", "/*")):
                    raise Comment(line)
        elif kind=='html':
            markup(text)
        else:
            hash_source(text,kind)
    return 1


def inspect_source(path):
    try:
        return check(path)
    except Comment as error:
        raise ValueError(f"Code comment in {path.name} at line {error}") from error


def scan():
    total = 0
    for name in inventory():
        path = ROOT / name
        if path.suffix != ".zip":
            total += inspect_source(path)
            continue
        with ZipFile(path) as archive, TemporaryDirectory() as tmp:
            for entry in archive.infolist():
                file = Path(tmp) / Path(entry.filename).name
                file.write_bytes(archive.read(entry))
                total += inspect_source(file)
    return total


if __name__ == "__main__":
    print(f"Checked {scan()} source files including the v3.1 control")
