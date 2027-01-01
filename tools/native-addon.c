// Original Node-API host for a single fixed-memory Wasm2C module.
#include <stdlib.h>
#include <node_api.h>
#include "module.h"
#include "wasm-rt-exceptions.h"
#include "wasm-rt-impl.h"

struct w2c_env {
  w2c_eid module;
  napi_env env;
  napi_value host; // call-scoped, never retained across JavaScript turns
  unsigned owners;
};

// Wasm2C has one trap target per thread. Re-entering any instance in this
// library from a host callback would overwrite the target.
static WASM_RT_THREAD_LOCAL int active;
static const char identity;
static napi_type_tag tag(void) {
  return (napi_type_tag){(uintptr_t)&identity,0x4549444f4c4f4e31ULL};
}
static napi_value failure(napi_env env, const char *why) {
  bool pending=false;
  napi_is_exception_pending(env,&pending);
  if (!pending) napi_throw_error(env,NULL,why);
  return NULL;
}
#define CHECK(expr) do { if ((expr)!=napi_ok) return failure(env,"Invalid native game call"); } while(0)
#define HOST(expr) do { if ((expr)!=napi_ok) { \
  if (scope) napi_close_handle_scope(env,scope); \
  failure(env,"Native game host callback failed"); \
  wasm_rt_trap(WASM_RT_TRAP_UNREACHABLE); } } while(0)

static napi_status read_u32(napi_env env,napi_value v,u32 *out) {
  napi_value n;
  napi_status s=napi_coerce_to_number(env,v,&n);
  return s==napi_ok?napi_get_value_uint32(env,n,out):s;
}
static napi_status read_f64(napi_env env,napi_value v,f64 *out) {
  napi_value n;
  napi_status s=napi_coerce_to_number(env,v,&n);
  return s==napi_ok?napi_get_value_double(env,n,out):s;
}
static napi_status box_u32(napi_env env,u32 v,napi_value *out) {
  return napi_create_int32(env,(int32_t)v,out);
}
#define box_f64 napi_create_double

static void release(napi_env env,void *data,void *hint) {
  struct w2c_env *ctx=hint;
  if (--ctx->owners) return;
  wasm2c_eid_free(&ctx->module);
  free(ctx);
}
static napi_value run_create(napi_env env,napi_callback_info info) {
  if (active) return failure(env,"Recursive native game call");
  struct w2c_env *ctx=calloc(1,sizeof(*ctx));
  if (!ctx) return failure(env,"Cannot allocate game instance");
  ctx->owners=1;
  wasm_rt_trap_t trap=wasm_rt_impl_try();
  if (trap) {
    release(env,NULL,ctx);
    return failure(env,wasm_rt_strerror(trap));
  }
  wasm2c_eid_instantiate(&ctx->module,ctx);
  wasm_rt_memory_t *mem=w2c_eid_memory(&ctx->module);
  napi_value buffer;
  if (napi_create_external_arraybuffer(env,mem->data,mem->size,release,ctx,&buffer)!=napi_ok) {
    release(env,NULL,ctx);
    return failure(env,"Native memory is unavailable on this host");
  }
  napi_type_tag type=tag();
  CHECK(napi_type_tag_object(env,buffer,&type));
  // Keep the module alive through a callback even if the host detaches
  // the backing store. Either the wrapper or the store may die first.
  CHECK(napi_wrap(env,buffer,ctx,release,ctx,NULL));
  ctx->owners++;
  return buffer;
}

#define ENTER(n) \
  size_t argc=n; napi_value argv[n]; \
  CHECK(napi_get_cb_info(env,info,&argc,argv,NULL,NULL)); \
  if (active || argc!=n) return failure(env,"Invalid or recursive native game call"); \
  bool ok=false; napi_type_tag type=tag(); \
  CHECK(napi_check_object_type_tag(env,argv[0],&type,&ok)); \
  if (!ok) return failure(env,"Wrong native game instance"); \
  void *ptr=NULL; CHECK(napi_unwrap(env,argv[0],&ptr)); \
  struct w2c_env *ctx=ptr
#define START_CALL() \
  void *base; size_t length; \
  CHECK(napi_get_arraybuffer_info(env,argv[0],&base,&length)); \
  wasm_rt_memory_t *mem=w2c_eid_memory(&ctx->module); \
  if (base!=mem->data || length!=mem->size) return failure(env,"Detached game memory"); \
  ctx->env=env; ctx->host=argv[1]; active=1; \
  wasm_rt_trap_t trap=wasm_rt_impl_try(); \
  if (trap) { END_CALL(); return failure(env,wasm_rt_strerror(trap)); }
#define END_CALL() do { active=0; ctx->host=NULL; ctx->env=NULL; } while(0)
#define REGISTER(name) do { napi_value fn; \
  CHECK(napi_create_function(env,#name,NAPI_AUTO_LENGTH,run_##name,NULL,&fn)); \
  CHECK(napi_set_named_property(env,exports,#name,fn)); } while(0)
#include "entry.h"
