#include "../src/nodal.h"
#undef NDEBUG
#include <assert.h>

static Circuit a,b;
static uint64_t seed=42727;
static double sample(void){
    seed=seed*UINT64_C(6364136223846793005)+1;
    return (double)(seed>>11)*0x1p-53;
}
static void apply(const Circuit *c,const double *x,double *y){
    V7_INDEX(c);
    for(int i=0;i<NN;i++)y[i]=c->d[i]*x[i];
    for(int i=0;i<NN;i++){
        for(int j=head[i];j<head[i+1];j++){
            y[i]+=c->u[j]*x[col[j]];
            y[col[j]]+=c->l[j]*x[i];
        }
    }
}
static void cache(int matched){
    assert(setup(&a,.1,matched)&&assemble_id4(&a,3.));
    a.q0[0]=1.;
    b=a;
    assert(eliminate(&b));
    assert(assemble_id4(&a,3.)&&assemble_id4(&b,3.));
    assert(!memcmp(a.r,b.r,sizeof a.r)&&!memcmp(a.d,b.d,sizeof a.d));
    assert(!memcmp(a.u,b.u,sizeof a.u)&&!memcmp(a.l,b.l,sizeof a.l));
    a.v[VDD]=NAN;
    a.v[CLK]=1.;
    assert(!assemble_id4(&a,6.)&&isnan(a.slope));
    a.v[VDD]=1.;
    a.v[CLK]=-0.;
    for(int i=-3;i<NC;i++){
        double h=i<-1?6.:3.;
        if(i>=0)a.v[i]=.73;
        b=a;
        b.slope=NAN;
        assert(assemble_id4(&a,h)&&assemble_id4(&b,h));
        assert(!memcmp(a.r,b.r,sizeof a.r)&&!memcmp(a.q,b.q,sizeof a.q)&&a.heat==b.heat);
        assert(!memcmp(a.d,b.d,sizeof a.d)&&!memcmp(a.u,b.u,sizeof a.u)&&!memcmp(a.l,b.l,sizeof a.l));
        if(i>=0)a.v[i]=V7_INITIAL(i);
    }
}
int main(void){
    assert(setup(&a,.1,1));
    V7_INDEX(&a);
#ifdef V7_WALK
    for(int i=0;i<NN;i++)for(int j=head[i];j<head[i+1];j++){
        int k=col[j],p=j+1;
        uint32_t m=a.mask[a.first[head[i+1]-p]+a.path[j]];
        for(int t=head[k];t<head[k+1];t++,m>>=1)
            if(m&1){assert(p<head[i+1]&&col[t]==col[p]);p++;}
        assert(!m&&p==head[i+1]);
    }
#endif
    int i=0;
    while(i<NN&&head[i+1]-head[i]<2)i++;
    assert(i<NN);
    int j=head[i],k=slot(&a,col[j],col[j+1]);
    assert(k>=0&&k<NZ);
    for(int t=0;t<NN;t++)a.d[t]=2.;
    memset(a.u,0,sizeof a.u);
    a.l[j]=a.u[j]=-1.;
    a.l[k]=a.u[k]=-0.;
    assert(eliminate(&a)&&!signbit(a.l[k])&&!signbit(a.u[k]));
    double worst=0.,residual=0.;
    int count=0;
    for(int matched=0;matched<=1;matched++){
        cache(matched);
        assert(setup(&a,.1,matched));
        assert(id4_solve(&a,0.));
        for(int k=0;k<64;k++){
            double x[NN],y[NN],v[NN],p[NN];
            const double eps=1.e-7;
            for(int i=0;i<NN;i++){
                a.v[i]=v[i]=sample();
                x[i]=2.*sample()-1.;
            }
            double h=1.+4.*sample();
            assert(assemble_id4(&a,h));
            b=a;
            assert(eliminate(&b));
            apply(&a,b.dx,y);
            for(int i=0;i<NN;i++){
                assert(isfinite(y[i]));
                residual=fmax(residual,fabs(y[i]+a.r[i]));
            }
            apply(&a,x,y);
            for(int i=0;i<NN;i++)a.v[i]=v[i]+eps*x[i];
            assert(assemble_id4(&a,h));
            memcpy(p,a.r,sizeof p);
            for(int i=0;i<NN;i++)a.v[i]=v[i]-eps*x[i];
            assert(assemble_id4(&a,h));
            for(int i=0;i<NN;i++){
                double d=(p[i]-a.r[i])/(2.*eps);
                assert(isfinite(d)&&isfinite(y[i]));
                worst=fmax(worst,fabs(y[i]-d)/(1.+fabs(y[i])));
                count++;
            }
        }
    }
    printf("{\"rows\":%d,\"scaled_jacobian_error\":%.12g,\"linear_residual_mA\":%.12g}\n",count,worst,residual);
    return worst<1.e-6&&residual<1.e-10?0:1;
}
