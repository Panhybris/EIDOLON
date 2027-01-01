// Single-threaded Film ABI. No language runtime owns the module's memory.
#include <stdlib.h>
#include <math.h>
#include "module.h"
#include "wasm-rt-exceptions.h"
#include "wasm-rt-impl.h"
#define API __declspec(dllexport)
typedef int (*dispatch_fn)(int, double *, int, double *);
struct w2c_env {
  w2c_eid module;
  dispatch_fn dispatch;
};
static WASM_RT_THREAD_LOCAL int active;

// Never longjmp across a managed frame. A failed callback returns first.
static double invoke(struct w2c_env *ctx, int id, double *args, int count) {
  double result=0;
  if (!ctx->dispatch(id,args,count,&result))
    wasm_rt_trap(WASM_RT_TRAP_UNREACHABLE);
  return result;
}
#include "entry.h"

API struct w2c_env *game_create(dispatch_fn dispatch, unsigned char **bytes, int *length) {
  if (active || !dispatch) return NULL;
  struct w2c_env *ctx=calloc(1,sizeof *ctx);
  if (!ctx) return NULL;
  ctx->dispatch=dispatch;
  wasm_rt_init();
  active=1;
  if (wasm_rt_impl_try()) {
    active=0;
    wasm2c_eid_free(&ctx->module);
    free(ctx);
    return NULL;
  }
  wasm2c_eid_instantiate(&ctx->module,ctx);
  wasm_rt_memory_t *mem=w2c_eid_memory(&ctx->module);
  active=0;
  *bytes=mem->data;
  *length=(int)mem->size;
  return ctx;
}
API const char *game_call(struct w2c_env *ctx, int op) {
  if (active || !ctx) return "Invalid or recursive game call";
  active=1;
  wasm_rt_trap_t trap=wasm_rt_impl_try();
  if (trap) {
    active=0;
    return wasm_rt_strerror(trap);
  }
  switch(op) {
    case 0: w2c_eid_init(&ctx->module); break;
    case 1: w2c_eid_step(&ctx->module); break;
    case 2: w2c_eid_render(&ctx->module); break;
    default: wasm_rt_trap(WASM_RT_TRAP_UNREACHABLE);
  }
  active=0;
  return NULL;
}
API void game_destroy(struct w2c_env *ctx) {
  if (!ctx || active) return;
  wasm2c_eid_free(&ctx->module);
  free(ctx);
  wasm_rt_free();
}
