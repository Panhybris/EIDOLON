// Inserted into the generated entry header by native.js.
#ifdef _WIN32
#include <windows.h>
static double millis(void) {
    LARGE_INTEGER t, freq;
    QueryPerformanceCounter(&t);
    QueryPerformanceFrequency(&freq);
    return 1000.0 * t.QuadPart / freq.QuadPart;
}
#else
static double millis(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return 1000.0 * t.tv_sec + 1e-6 * t.tv_nsec;
}
#endif

enum { count = 32769, steps = 384 };

static u32 checksum(u32 offset) {
    u32 h = 2166136261u;
    const u8 *bytes = w2c_eid_memory(&module)->data + offset;
    for (size_t i = 0; i < sizeof(double)*count; ++i) h = (h ^ bytes[i])*16777619u;
    return h;
}

static void benchmark(void) {
    void (*volatile measure)(w2c_eid *, u32) = w2c_eid_measure;
    for (int round = -2; round < 3; ++round) {
        w2c_eid_reset(&module, count);
        double t0 = millis();
        w2c_eid_advance(&module, count, steps, 0.9995, 0.00025);
        double t1 = millis();
        for (int j = 0; j < steps; ++j) measure(&module, count);
        double t2 = millis();
        if (round >= 0)
            printf("%.8f %.8f %u %u %u\n", t1-t0, t2-t1,
                   checksum(DISPLACEMENT), checksum(VELOCITY), checksum(ENERGY));
    }
}
#define PARAMS 0
#define RUN benchmark()
