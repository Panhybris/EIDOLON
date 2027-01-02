// Standalone scalar command-line ABI for wasm2c-generated EIDOLON kernels.
#include <errno.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "module.h"
#include "wasm-rt-exceptions.h"
#include "wasm-rt-impl.h"

struct w2c_env { clock_t began; };
static struct w2c_env env;
static w2c_eid module;
#include "entry.h"

static void bad_argument(void) {
    fputs("Invalid numerical argument\n", stderr);
    exit(2);
}

static u32 read_int(const char *s) {
    char *end;
    errno = 0;
    long long value = strtoll(s, &end, 10);
    if (errno || end == s || *end || value < INT32_MIN || value > INT32_MAX) bad_argument();
    return (u32)value;
}

static u32 read_bool(const char *s) {
    u32 value = read_int(s);
    if (value > 1) bad_argument();
    return value;
}

static f64 read_num(const char *s) {
    char *end;
    errno = 0;
    double value = strtod(s, &end);
    if (end == s || *end || (errno == ERANGE && isinf(value))) bad_argument();
    return value;
}

void w2c_env_contract(struct w2c_env *ctx, u32 index) {
    fprintf(stderr, "%s\n", contracts[index]);
    exit(1);
}

void w2c_env_busy(struct w2c_env *ctx, u32 line) {
    if ((double)(clock() - ctx->began) / CLOCKS_PER_SEC > 60) {
        fprintf(stderr, "%s:%u: loop exceeded its time limit\n", files[line/1000000], line%1000000);
        exit(1);
    }
}

static u32 *reported;
static size_t report_count;
void w2c_env_past(struct w2c_env *ctx, u32 line, u32 i, u32 n) {
    if ((int32_t)n < 0) { // not about a list: see noRoom in src/node.js
        if ((int32_t)n == -2) fputs("A function keeps calling itself and never comes back\n", stderr);
        else fprintf(stderr, "%s:%u: There is no room for a text of %u bytes\n", files[line/1000000], line%1000000, i);
        exit(1);
    }
    for (size_t j=0; j<report_count; ++j) if (reported[j] == line) return;
    u32 *next = realloc(reported, (report_count + 1) * sizeof(u32));
    if (!next) exit(1);
    reported = next;
    reported[report_count++] = line;
    fprintf(stderr, "%s:%u: position %d outside array of length %u\n",
            files[line/1000000], line%1000000, (int32_t)i, n);
}

f64 w2c_env_exp(struct w2c_env *ctx, f64 x) { return exp(x); }
f64 w2c_env_log(struct w2c_env *ctx, f64 x) { return log(x); }
f64 w2c_env_pow(struct w2c_env *ctx, f64 x, f64 y) { return pow(x, y); }
f64 w2c_env_atan2(struct w2c_env *ctx, f64 y, f64 x) { return atan2(y, x); }

#ifdef NATIVE_APP
#include "native-app.h"
#endif

int main(int argc, char **argv) {
#ifdef NATIVE_APP
    app_options(argc, argv);
#else
    if (argc != PARAMS + 1) {
        fprintf(stderr, "Expected %d numerical arguments\n", PARAMS);
        return 2;
    }
#endif
    wasm_rt_init();
    wasm_rt_trap_t trap = wasm_rt_impl_try();
    if (trap) {
        fprintf(stderr, "Native trap: %s\n", wasm_rt_strerror(trap));
        return 1;
    }
    INSTANTIATE;
    env.began = clock();
#ifdef NATIVE_APP
    app_run();
#else
    RUN;
#endif
    wasm2c_eid_free(&module);
    wasm_rt_free();
    free(reported);
    return 0;
}
