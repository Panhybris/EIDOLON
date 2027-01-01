// Same driver compiled once as a C++ reference and once as the C entry
// for each EIDOLON module. Validate every result outside the timed region.
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <windows.h>
enum { points=65537, tickets=6143, depots=73, samples=131075 };
static double millis(void) {
    LARGE_INTEGER t,f;
    QueryPerformanceCounter(&t);
    QueryPerformanceFrequency(&f);
    return 1000.0*t.QuadPart/f.QuadPart;
}
#ifdef __cplusplus
static double start_x[points],delta_x[points],current_x[points],pixel_x[points],pixel_right[points];
static double fare[tickets],receipts[depots];
static int32_t destination[tickets];
static double heights[samples],surface_y[samples];
static void smooth(int stop) {
    for(int i=2;i<stop;i++) {
        double edge=heights[i-2]+heights[i+2];
        double near_pair=heights[i-1]+heights[i+1];
        surface_y[i]=(edge+near_pair*4.+heights[i]*6.)/16.;
    }
}
static void animate(void) {
    for(int i=0;i<points;i++) {
        current_x[i]=start_x[i]+delta_x[i]*0.125;
        pixel_x[i]=current_x[i]*64.;
        pixel_right[i]=pixel_x[i]+1.;
    }
}
static void settle(void) {
    for(int i=0;i<depots;i++) receipts[i]=0.;
    for(int i=0;i<tickets;i++) {
        const unsigned k=(unsigned)destination[i];
        if(k<depots) receipts[k]+=fare[i];
    }
}
int main() {
    void (*volatile update)(void)=animate;
    void (*volatile total)(void)=settle;
    void (*volatile filter)(int)=smooth;
#define FILTER(n) filter(n)
#define CALL(f) f()
#else
static void run_scene(void) {
    void (*volatile update)(w2c_eid*)=w2c_eid_animate;
    void (*volatile total)(w2c_eid*)=w2c_eid_settle;
    void (*volatile filter)(w2c_eid*,u32)=w2c_eid_smooth;
#define FILTER(n) filter(&module,n)
#define CALL(f) f(&module)
#endif
    for(int i=0;i<points;i++) {
        start_x[i]=(i%127-63)*0.125;
        delta_x[i]=(i%43-21)*0.25;
    }
    for(int i=0;i<tickets;i++) {
        destination[i]=(i*17+11)%75;
        fare[i]=((i*7)%211+3)/100.;
    }
    for(int i=0;i<samples;i++) heights[i]=((i*13)%211-80)*0.125;
    for(int r=0;r<40;r++) {
        double a=millis();
        for(int j=0;j<20;j++) {
            start_x[(j*31+r*53)%points]+=0.125;
            CALL(update);
        }
        double b=millis();
        for(int j=0;j<300;j++) {
            fare[(j*101+r*37)%tickets]+=0.25;
            CALL(total);
        }
        double c=millis();
        for(int j=0;j<20;j++) {
            heights[((20*r+j)*557)%samples]+=0.0625;
            FILTER(samples-2);
        }
        double d=millis();
        for(int i=0;i<samples;i++) {
            double y=0.;
            if(i>=2 && i<samples-2) {
                double edge=heights[i-2]+heights[i+2];
                double pair=heights[i-1]+heights[i+1];
                y=(edge+pair*4.+heights[i]*6.)/16.;
            }
            if(surface_y[i]!=y) abort();
        }
        for(int i=0;i<points;i++) {
            double x=start_x[i]+delta_x[i]*0.125;
            if(current_x[i]!=x || pixel_x[i]!=64.*x || pixel_right[i]!=64.*x+1.) abort();
        }
        for(int k=0;k<depots;k++) {
            double sum=0.;
            for(int j=0;j<tickets;j++) if(destination[j]==k) sum+=fare[j];
            if(receipts[k]!=sum) abort();
        }
        if(r>=10) printf("%.7f %.7f %.7f %.17g %.17g %.17g\n",
            b-a,c-b,d-c,pixel_right[r],receipts[r],surface_y[r]);
    }
#ifdef __cplusplus
    return 0;
#endif
}
#ifndef __cplusplus
#define PARAMS 0
#define RUN run_scene()
#endif
