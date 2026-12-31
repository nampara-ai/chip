#include "../layer3/spacetime_cache.c"
#include <assert.h>
static void write_file(const uint8_t *data, size_t n) {
    FILE *fp = fopen("cache.bad", "wb");
    assert(fp);
    assert(fwrite(data, 1, n, fp) == n);
    assert(fclose(fp) == 0);
}
static void assert_no_load(SpacetimeCache *dest, const uint8_t *data, size_t n) {
    SpacetimeCache descriptor = *dest;
    StCacheEntry backup[64];
    memcpy(backup,dest->table,sizeof backup);
    write_file(data,n);
    assert(!stcache_load(dest, "cache.bad"));
    assert(memcmp(&descriptor,dest,sizeof descriptor) == 0);
    assert(memcmp(backup,dest->table,sizeof backup) == 0);
}
static void set_checksum(uint8_t *data,size_t n){
    put_u64(data+n-8,checksum(data,n-8));
}
int main(void) {
    SpacetimeCache source, target;
    assert(stcache_init(&source,64));
    assert(stcache_init(&target,64));
    assert(stcache_save(&source,"cache.empty"));
    assert(stcache_load(&target,"cache.empty"));

    const Id4State a = {0xEEEEFFFFCCCC0001ULL,0x1200,217,14};
    const Id4State b = {0x12349876ACDEDABFULL,0xCAFE,9,1};
    Id4State result;
    uint8_t k;
    stcache_insert(&target,1,b,23,b);
    stcache_insert(&source,1,a,1,b);
    stcache_insert(&source,1,b,1,a);
    assert(stcache_try_compose(&source,1,a,1));
    assert(source.hits == 2 && source.dispatch_hits == 0 && source.cycles_skipped == 0);
    assert(stcache_lookup_max(&source,1,a,3,&result,&k));
    assert(k==1 && id4_state_eq(result,b));
    assert(source.hits == 3 && source.dispatch_hits == 1 && source.cycles_skipped == 2);
    assert(stcache_save(&source,"cache.valid"));
    uint8_t data[512], tmp[512];
    FILE *fp=fopen("cache.valid","rb");
    assert(fp);
    size_t n=fread(data,1,sizeof data,fp);
    assert(feof(fp));
    assert(n==124);
    assert(fclose(fp)==0);
    for (size_t p=0;p<n;p++) {
        assert_no_load(&target,data,p);
        for (int bit=0;bit<8;bit++) {
            data[p]^=1<<bit;
            assert_no_load(&target,data,n);
            data[p]^=1<<bit;
        }
    }
    data[n]=42;
    assert_no_load(&target,data,n+1);
    memcpy(tmp,data,n);
    tmp[16]=4;
    set_checksum(tmp,n);
    assert_no_load(&target,tmp,n);
    memcpy(tmp,data,n);
    tmp[HEADER_BYTES+KEY_BYTES-1]=61;
    set_checksum(tmp,n);
    assert_no_load(&target,tmp,n);
    memcpy(tmp,data,n);
    tmp[HEADER_BYTES+KEY_BYTES-2]=16;
    set_checksum(tmp,n);
    assert_no_load(&target,tmp,n);
    memcpy(tmp,data,n);
    tmp[HEADER_BYTES+RECORD_BYTES-1]=16;
    set_checksum(tmp,n);
    assert_no_load(&target,tmp,n);
    memcpy(tmp,data,n);
    memcpy(tmp+HEADER_BYTES+RECORD_BYTES,tmp+HEADER_BYTES,RECORD_BYTES);
    set_checksum(tmp,n);
    assert_no_load(&target,tmp,n);
    assert(stcache_load(&target,"cache.valid"));
    assert(stcache_lookup_max(&target,1,a,100,&result,&k) && k==2 && id4_state_eq(result,a));
    assert(stcache_lookup_max(&target,1,b,1ULL<<23,&result,&k) && k==23 && id4_state_eq(result,b));
    stcache_free(&target);
    assert(stcache_init(&target,64));
    stcache_insert(&target,1,a,2,a);
    stcache_insert(&target,1,b,1,a);
    stcache_insert(&target,1,a,1,b);
    assert(stcache_save(&target,"cache.second"));
    fp = fopen("cache.second", "rb");
    assert(fp && fread(tmp,1,sizeof tmp,fp) == n);
    assert(feof(fp) && fclose(fp)==0 && !memcmp(tmp,data,n));
    assert(!stcache_save(&target,"."));
    assert(!stcache_save(&target,"missing_dir/target"));
    for(unsigned int i=0;i<5000;i++) stcache_insert(&target,i,a,i%61,b);
    assert(stcache_save(&target,"cache.evicted"));
    assert(stcache_load(&source,"cache.evicted"));
    stcache_free(&source);
    stcache_free(&target);
    puts("PASS cache integrity, 992 bit flips, 124 truncations, dispatch accounting");
    return 0;
}
