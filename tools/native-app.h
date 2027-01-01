// Command-line host for the ordinary, unshared EIDOLON module.
// Text values use the same one-byte alphabet and intern table as src/keep.js.
#include <string.h>
#ifdef _WIN32
#include <windows.h>
#include <shellapi.h>
#include <io.h>
#include <fcntl.h>
#endif

typedef struct { const u8 *p; u32 n; } Text;
static int nargs;
static char **args;
static u32 steps;
static int use_input;
static u32 input;
static u8 *memory;
static size_t capacity;

static _Noreturn void fail(const char *msg) {
    fprintf(stderr, "%s\n", msg);
    exit(1);
}

static _Noreturn void at_line(u32 line, const char *msg) {
    fprintf(stderr, "%s:%u: %s\n", files[line/1000000], line%1000000, msg);
    exit(1);
}

static u32 word(u32 addr) {
    if ((u64)addr + 4 > capacity) fail("Invalid host memory address");
    u32 v;
    memcpy(&v, memory+addr, 4);
    return v;
}

static void put_word(u32 addr, u32 v) {
    if ((u64)addr + 4 > capacity) fail("Invalid host memory address");
    memcpy(memory+addr, &v, 4);
}

static Text text(u32 addr) {
    if (!addr) return (Text){memory,0};
    u32 n = word(addr);
    if ((u64)addr + 4 + n > capacity) fail("Invalid text length");
    return (Text){memory+addr+4,n};
}

static u32 intern(Text s) {
    u32 h = 5381;
    for (u32 j=0; j<s.n; ++j) h = h*33 + s.p[j];
    for (u32 k=0; k<4096; ++k) {
        u32 slot = TABLE + 4*(((h>>4) + k) & 4095);
        u32 a = word(slot);
        if (!a) {
            u32 used = word(HEAP_P);
            if ((u64)used + s.n + 8 > HEAP_CAP) fail("Text storage is full");
            a = HEAP + used;
            put_word(a,s.n);
            memmove(memory+a+4,s.p,s.n);
            put_word(HEAP_P,(used+s.n+7) & ~3u);
            put_word(slot,a);
            return a;
        }
        Text t = text(a);
        if (t.n == s.n && !memcmp(t.p,s.p,s.n)) return a;
    }
    fail("Text storage is full");
}

// Text is stored as UTF-8, and positions count whole characters.
static int follows(u8 k) { return (k&192)==128; }
static u32 chars(Text s) {
    u32 n = 0;
    for (u32 j=0; j<s.n; ++j) n += !follows(s.p[j]);
    return n;
}
static u32 offset(Text s, u32 want) { // byte where character `want` begins
    u32 j = 0;
    for (; j<s.n; ++j) if (!follows(s.p[j]) && !want--) break;
    return j;
}
static u32 codepoint(const u8 *s, const u8 *end) {
    u32 c = *s++;
    if (c<128) return c;
    int tail = c<224 ? 1 : c<240 ? 2 : 3;
    c &= 63 >> tail;
    while (tail-- && s<end) c = (c<<6) | (*s++&63);
    return c;
}

static void *allocate(size_t bytes) {
    void *p = malloc(bytes ? bytes : 1);
    if (!p) fail("Out of memory");
    return p;
}

#ifdef _WIN32
static char *utf8(const wchar_t *s, int n, int *bytes) {
    *bytes = WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,s,n,NULL,0,NULL,NULL);
    if (!*bytes) fail("Invalid Unicode text");
    char *result = allocate(*bytes);
    if (!WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,s,n,result,*bytes,NULL,NULL))
        fail("Invalid Unicode text");
    return result;
}

static char *nfc(const char *s, int *n) {
    int len = MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,s,*n,NULL,0);
    if (!len) fail("Invalid UTF-8");
    wchar_t *w = allocate(sizeof(wchar_t)*len);
    MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,s,*n,w,len);
    int size = NormalizeString(NormalizationC,w,len,NULL,0);
    if (size<=0) fail("Invalid Unicode text");
    wchar_t *norm = allocate(sizeof(wchar_t)*size);
    int out = NormalizeString(NormalizationC,w,len,norm,size);
    if (out<=0) fail("Cannot normalize Unicode text");
    char *result = utf8(norm,out,n);
    free(w);
    free(norm);
    return result;
}
#endif

static u32 import_text(const char *raw, int n) {
    if (!n) return intern((Text){memory,0});
#ifdef _WIN32
    char *normalized = nfc(raw,&n);
    raw = normalized;
#endif
    const u8 *s = (const u8 *)raw;
    for (int i=0; i<n;) {
        u32 c = s[i++];
        if (c>=128) {
            if (c<194 || c>244) fail("Invalid UTF-8");
            int tail = c<224 ? 1 : c<240 ? 2 : 3;
            c &= 63 >> tail;
            for (int j=0; j<tail; ++j) {
                if (i>=n || (s[i]&192)!=128) fail("Invalid UTF-8");
                c = (c<<6) | (s[i++]&63);
            }
            if ((tail==2 && c<2048) || (tail==3 && c<65536) ||
                (c>=0xd800 && c<=0xdfff) || c>0x10ffff) fail("Invalid UTF-8");
        }
    }
    u32 p = intern((Text){(u8 *)s,n});
#ifdef _WIN32
    free(normalized);
#endif
    return p;
}

void w2c_env_print(struct w2c_env *ctx, u32 addr) {
    Text s = text(addr);
    fwrite(s.p,1,s.n,stdout);
    putchar('\n');
}

static void check(u32 line, u32 i, u32 count) {
    if (i<count) return;
    char why[96];
    snprintf(why,sizeof why,"Index %d outside 0..%u",(int32_t)i,count);
    at_line(line,why);
}

u32 w2c_env_std_arg_count(struct w2c_env *ctx, u32 line) { return nargs; }
u32 w2c_env_std_argument(struct w2c_env *ctx, u32 line, u32 i) {
    check(line,i,nargs);
    return import_text(args[i],(int)strlen(args[i]));
}

u32 w2c_env_std_read_stdin(struct w2c_env *ctx, u32 line) {
    if (!input) {
        if (!use_input) return import_text("",0);
        const size_t max = HEAP_CAP*4;
        char *data = allocate(max+1);
        size_t n = fread(data,1,max+1,stdin);
        if (ferror(stdin)) at_line(line,"Cannot read stdin");
        if (n>max) at_line(line,"Input is too large");
        input = import_text(data,(int)n);
        free(data);
    }
    return input;
}

u32 w2c_env_std_char_count(struct w2c_env *ctx, u32 line, u32 s) { return chars(text(s)); }
static u32 position(int32_t i, int32_t n) {
    if (i<0) return i < -n ? 0 : n+i;
    return i>n ? n : i;
}
u32 w2c_env_std_substring(struct w2c_env *ctx, u32 line, u32 addr, u32 a, u32 b) {
    Text s = text(addr);
    u32 n = chars(s), lo = offset(s,position(a,n)), hi = offset(s,position(b,n));
    return intern((Text){s.p+lo,hi>lo ? hi-lo : 0});
}

static int space(u32 c) {
    return (c>=9 && c<=13) || c==32 || c==160 || c==0x1680 || (c>=0x2000 && c<=0x200a) ||
           c==0x2028 || c==0x2029 || c==0x202f || c==0x205f || c==0x3000 || c==0xfeff;
}
static Text trimmed(Text s) {
    while (s.n && space(codepoint(s.p,s.p+s.n))) { u32 k = offset(s,1); s.p += k; s.n -= k; }
    while (s.n) {
        u32 k = s.n-1;
        while (k && follows(s.p[k])) --k;
        if (!space(codepoint(s.p+k,s.p+s.n))) break;
        s.n = k;
    }
    return s;
}
u32 w2c_env_std_trim(struct w2c_env *ctx, u32 line, u32 addr) { return intern(trimmed(text(addr))); }

// Line splitting recognizes LF, CR and CRLF and drops one trailing empty line.
// The imported stdin value is immutable, so sequential reads can resume.
static u32 split(u32 line, u32 addr, u32 separator, int lines, int count, u32 want) {
    Text s = text(addr), sep = text(separator);
    if (!lines && !sep.n) {
        u32 n = chars(s);
        if (count) return n;
        check(line,want,n);
        u32 lo = offset(s,want);
        return intern((Text){s.p+lo,offset(s,want+1)-lo});
    }
    static u32 next_line, next_start;
    u32 start=0, index=0;
    int resume = lines && !count && addr && addr==input;
    if (resume && want>=next_line) { start=next_start; index=next_line; }
    for (u32 j=start; j<=s.n; ++j) {
        u32 skip = 0;
        if (j==s.n) {
            if (lines && start==j) break;
        } else if (lines) {
            if (s.p[j]!='\r' && s.p[j]!='\n') continue;
            skip = s.p[j]=='\r' && j+1<s.n && s.p[j+1]=='\n' ? 2 : 1;
        } else {
            if (sep.n>s.n-j || memcmp(s.p+j,sep.p,sep.n)) continue;
            skip = sep.n;
        }
        if (!count && index==want) {
            if (resume) { next_start=j+skip; next_line=index+1; }
            return intern((Text){s.p+start,j-start});
        }
        ++index;
        if (!skip) break;
        start = j+skip;
        j = start-1;
    }
    if (!count) check(line,want,index);
    return index;
}

u32 w2c_env_std_line_count(struct w2c_env *ctx, u32 line, u32 s) { return split(line,s,0,1,1,0); }
u32 w2c_env_std_line_at(struct w2c_env *ctx, u32 line, u32 s, u32 i) { return split(line,s,0,1,0,i); }
u32 w2c_env_std_part_count(struct w2c_env *ctx, u32 line, u32 s, u32 sep) { return split(line,s,sep,0,1,0); }
u32 w2c_env_std_part_at(struct w2c_env *ctx, u32 line, u32 s, u32 sep, u32 i) { return split(line,s,sep,0,0,i); }

static int decimal(Text s, double *out) {
    s = trimmed(s);
    if (!s.n) return 0;
    // strtod also accepts hex, NaN and infinity. Require a decimal token.
    for (u32 i=0; i<s.n; ++i) {
        u8 c = s.p[i];
        if ((c<'0' || c>'9') && c!='.' && c!='+' && c!='-' && c!='e' && c!='E') return 0;
    }
    char *buf=allocate(s.n+1), *end;
    memcpy(buf,s.p,s.n);
    buf[s.n]=0;
    *out = strtod(buf,&end);
    int ok = end==buf+s.n && isfinite(*out);
    free(buf);
    return ok;
}
u32 w2c_env_std_is_number(struct w2c_env *ctx, u32 line, u32 s) {
    double value;
    return decimal(text(s),&value);
}
f64 w2c_env_std_parse_number(struct w2c_env *ctx, u32 line, u32 s) {
    double value;
    if (!decimal(text(s),&value)) at_line(line,"Expected a finite decimal number");
    return value;
}

void w2c_env_together(struct w2c_env *ctx, u32 site, u32 a, u32 z) {
    w2c_eid_part(&module,site,a,z);
}
// The module declares these even for applications that do not use them.
// The driver rejects users of these services before starting the linker.
void w2c_env_save(struct w2c_env *ctx, u32 p) { fail("Unavailable save service"); }
void w2c_env_load(struct w2c_env *ctx, u32 p) { fail("Unavailable load service"); }
u32 w2c_env_saved(struct w2c_env *ctx, u32 p) { fail("Unavailable save service"); }
u32 w2c_env_numbers(struct w2c_env *ctx, u32 f, u32 what, u32 at, u32 n) { fail("Unavailable asset service"); }

static void app_options(int argc, char **argv) {
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
    _setmode(_fileno(stdout),_O_BINARY);
    wchar_t **wide = CommandLineToArgvW(GetCommandLineW(),&argc);
    if (!wide) fail("Cannot read arguments");
    argv = allocate(sizeof(char *)*argc);
    for (int i=0, bytes; i<argc; ++i) argv[i]=utf8(wide[i],-1,&bytes);
    LocalFree(wide);
#endif
    for (int i=1; i<argc; ++i) {
        if (!strcmp(argv[i],"--")) { nargs=argc-i-1; args=argv+i+1; break; }
        if (!strcmp(argv[i],"--stdin")) { use_input=1; continue; }
        if (!strcmp(argv[i],"--steps") && i+1<argc) {
            const char *s = argv[++i];
            if (!*s || strspn(s,"0123456789")!=strlen(s)) fail("Expected a nonnegative step count");
            steps=read_int(s);
            continue;
        }
        fail("Use [--steps N] [--stdin] [-- arguments...]");
    }
}

static void app_run(void) {
    wasm_rt_memory_t *mem = w2c_eid_memory(&module);
    memory = mem->data;
    capacity = mem->size;
    if (capacity < HEAP+HEAP_CAP || capacity < TABLE+4096*4) fail("Invalid host memory layout");
    for (u32 i=0; i<=steps; ++i) {
        env.began = clock();
        if (i) w2c_eid_step(&module);
        else w2c_eid_init(&module);
        if (word(FULL)) fail("Native object capacity exceeded");
        if (word(HEAP_P)>200000 && i<steps) fail("Native text storage needs compaction");
    }
    if (fflush(stdout) || ferror(stdout)) fail("Cannot write stdout");
}
