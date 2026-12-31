from check import *
import hashlib
from oracle import FINGERPRINT
path=dst/'marks.bin'
require(hashlib.sha256(path.read_bytes()).hexdigest()==FINGERPRINT,'reference')
for panels in (1,8):
    binary=dst/f'sanitize-{panels}'
    args=['gcc','-I'+str(root),'-std=c17','-O1','-g','-Wall','-Wextra','-Wpedantic','-Werror','-fsanitize=address,undefined',
          '-fno-sanitize-recover=all','-fno-omit-frame-pointer','-fno-pie','-no-pie',f'-DPANELS={panels}',here/'sanitize.c','-ldl','-o',binary]
    subprocess.run(args,check=True)
    print('panel count',panels,flush=True)
    subprocess.run([binary,path]+[roms[k].hex() for k in ORDER],env=dict(os.environ,ASAN_OPTIONS='detect_leaks='+os.environ.get('CHECK_LEAKS','0')+':halt_on_error=1'),check=True)
