from pathlib import Path
import sys

base = Path(__file__).resolve().parents[1]/"v3.5"/"checks.c"
source = base.read_text()
for before, after in [
    ('if (m == 1) observe(1,(Debit){0,0},(Debit){0,0});',
     '''if (m == 1) {
            observe(1,(Debit){0,0},(Debit){21825,4095});
            if (!self) {
                const char *kind = dlsym(modules[1].dl_handle,"id4_plan_3");
                if (!kind || strcmp(kind,"cascade")) fail("wrong witness backend");
            }
        }'''),
    ('if ((record(1).cycles!=0) != (i>=10)) fail("variant coverage");',
     '''char key[32];
                snprintf(key,sizeof key,"id4_plan_%u",head);
                const char *kind=dlsym(modules[1].dl_handle,key);
                if ((kind && !strcmp(kind,"packed")) != (i>=10)) fail("packed eligibility");
                if ((record(1).cycles!=0) != (i!=0 && i!=6 && i!=9)) fail("variant coverage");''')]:
    if source.count(before) != 1:
        raise ValueError("archived source drift")
    source = source.replace(before,after)
Path(sys.argv[1]).write_text(source)
