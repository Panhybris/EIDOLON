// The graphics card, with nothing in between: buffers, compute shaders and hardware ray tracing through Vulkan.
using System.Runtime.InteropServices;
using static EidolonFilm.Vk;
namespace EidolonFilm;

public unsafe class Buf { public ulong h, mem, size, addr; public void* map; public Span<T> Span<T>() where T : unmanaged => new(map, (int)(size / (ulong)sizeof(T))); }
public class Accel { public ulong h, addr; public Buf buf; public Buf scratch, inst; public int cap; }
public class Pipe { public ulong h; }

public unsafe partial class Gpu {
    [DllImport("vulkan-1")] static extern nint vkGetInstanceProcAddr(nint inst, byte* name);
    nint inst, phys, dev, queue, cmd; ulong pool, fence, descSet, layout, setLayout; uint family; VkPhysicalDeviceMemoryProperties memProps; ulong scratchAlign = 256;
    public string Name; public ulong used; public const int BINDINGS = 16; public double lastMs;

    static void Ck(int r, string what) { if (r != 0) throw new Exception($"The graphics driver reported error {r} while trying to {what}" + (r == -4 ? " (the GPU was reset: try --tiles 2 or a smaller size)" : r is -1 or -2 ? " (not enough memory: close other programs or lower the detail)" : "")); }
    static byte* S(string s) => (byte*)Marshal.StringToHGlobalAnsi(s);
    // Windows calls the loader vulkan-1. Linux distributions ship it as libvulkan.so.1.
    static Gpu() {
        if(!OperatingSystem.IsWindows()) NativeLibrary.SetDllImportResolver(typeof(Gpu).Assembly,(name,assembly,path)=>
            name=="vulkan-1" && NativeLibrary.TryLoad(OperatingSystem.IsMacOS()?"libvulkan.1.dylib":"libvulkan.so.1",out var h) ? h : 0);
    }
    public Gpu(bool enablePresent = false) {
        Load(n => vkGetInstanceProcAddr(0, S(n)));
        var app = new VkApplicationInfo { sType = VK_STRUCTURE_TYPE_APPLICATION_INFO, apiVersion = (1u << 22) | (2u << 12) };
        var iexts = stackalloc byte*[2];
        iexts[0] = S("VK_KHR_surface");
        iexts[1] = S("VK_KHR_win32_surface");
        var ici = new VkInstanceCreateInfo {
            sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO, pApplicationInfo = &app,
            enabledExtensionCount = enablePresent && OperatingSystem.IsWindows() ? 2u : 0u,
            ppEnabledExtensionNames = enablePresent && OperatingSystem.IsWindows() ? iexts : null
        };
        nint i; Ck(vkCreateInstance(&ici, null, &i), "start Vulkan"); inst = i; Load(n => vkGetInstanceProcAddr(inst, S(n)));
        uint cnt = 0; vkEnumeratePhysicalDevices(inst, &cnt, null); var ds = stackalloc nint[(int)cnt]; vkEnumeratePhysicalDevices(inst, &cnt, ds); int best = -1;
        for (int d = 0; d < cnt; d++) {
            var asp = new VkPhysicalDeviceAccelerationStructurePropertiesKHR { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_ACCELERATION_STRUCTURE_PROPERTIES_KHR }; var p = new VkPhysicalDeviceProperties2 { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_PROPERTIES_2, pNext = &asp }; vkGetPhysicalDeviceProperties2(ds[d], &p);
            uint en = 0; vkEnumerateDeviceExtensionProperties(ds[d], null, &en, null); var ex = new VkExtensionProperties[en]; bool rq = false; fixed (VkExtensionProperties* e = ex) { vkEnumerateDeviceExtensionProperties(ds[d], null, &en, e); for (int k = 0; k < en; k++) rq |= Marshal.PtrToStringAnsi((nint)e[k].extensionName) == "VK_KHR_ray_query"; }
            int score = !rq ? -1 : p.properties.deviceType == VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU ? 2 : 1; if (score > best) { best = score; phys = ds[d]; Name = Marshal.PtrToStringAnsi((nint)p.properties.deviceName); scratchAlign = Math.Max(256, asp.minAccelerationStructureScratchOffsetAlignment); }
        }
        if (best < 0) throw new Exception("No graphics card with hardware ray tracing (VK_KHR_ray_query) was found. An NVIDIA RTX, AMD RX 6000 or Intel Arc card is needed.");
        uint qn = 0; vkGetPhysicalDeviceQueueFamilyProperties(phys, &qn, null); var qs = stackalloc VkQueueFamilyProperties[(int)qn]; vkGetPhysicalDeviceQueueFamilyProperties(phys, &qn, qs); for (uint q = 0; q < qn; q++) if ((qs[q].queueFlags & VK_QUEUE_COMPUTE_BIT) != 0) { family = q; break; }
        float pr = .5f; var qci = new VkDeviceQueueCreateInfo { sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO, queueFamilyIndex = family, queueCount = 1, pQueuePriorities = &pr };
        var frq = new VkPhysicalDeviceRayQueryFeaturesKHR { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_RAY_QUERY_FEATURES_KHR, rayQuery = 1 };
        var fas = new VkPhysicalDeviceAccelerationStructureFeaturesKHR { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_ACCELERATION_STRUCTURE_FEATURES_KHR, accelerationStructure = 1, pNext = &frq };
        // Round strands traced by the card itself, for hair. Only RTX 50 cards and later have this.
        uint xn = 0; vkEnumerateDeviceExtensionProperties(phys, null, &xn, null); var all = new VkExtensionProperties[xn];
        fixed (VkExtensionProperties* e = all) { vkEnumerateDeviceExtensionProperties(phys, null, &xn, e); for (int k = 0; k < xn; k++) roundStrands |= Marshal.PtrToStringAnsi((nint)e[k].extensionName) == "VK_NV_ray_tracing_linear_swept_spheres"; }
        if (Environment.GetEnvironmentVariable("EIDOLON_FLAT_HAIR") == "1") roundStrands = false;
        var fss = new StrandFeatures { sType = 1000429008, strands = 1 }; if (roundStrands) frq.pNext = &fss;
        var f12 = new VkPhysicalDeviceVulkan12Features { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_2_FEATURES, bufferDeviceAddress = 1, scalarBlockLayout = 1, pNext = &fas };
        var f2 = new VkPhysicalDeviceFeatures2 { sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_FEATURES_2, pNext = &f12 }; f2.features.shaderInt64 = 1;
        var exts = stackalloc byte*[5]; exts[0] = S("VK_KHR_ray_query"); exts[1] = S("VK_KHR_acceleration_structure"); exts[2] = S("VK_KHR_deferred_host_operations");
        uint devExtCount = 3; if (enablePresent && OperatingSystem.IsWindows()) exts[devExtCount++] = S("VK_KHR_swapchain"); if (roundStrands) exts[devExtCount++] = S("VK_NV_ray_tracing_linear_swept_spheres");
        var dci = new VkDeviceCreateInfo { sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO, pNext = &f2, queueCreateInfoCount = 1, pQueueCreateInfos = &qci, enabledExtensionCount = devExtCount, ppEnabledExtensionNames = exts };
        nint dv; Ck(vkCreateDevice(phys, &dci, null, &dv), "open the graphics card"); dev = dv; nint qu; vkGetDeviceQueue(dev, family, 0, &qu); queue = qu; fixed (VkPhysicalDeviceMemoryProperties* m = &memProps) vkGetPhysicalDeviceMemoryProperties(phys, m);
        var pci = new VkCommandPoolCreateInfo { sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO, flags = 2, queueFamilyIndex = family }; ulong po; Ck(vkCreateCommandPool(dev, &pci, null, &po), "make a command pool"); pool = po;
        var cai = new VkCommandBufferAllocateInfo { sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO, commandPool = pool, commandBufferCount = 1 }; nint cb; Ck(vkAllocateCommandBuffers(dev, &cai, &cb), "make a command buffer"); cmd = cb;
        var fci = new VkFenceCreateInfo { sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO }; ulong fe; Ck(vkCreateFence(dev, &fci, null, &fe), "make a fence"); fence = fe;
        // one shared descriptor set: binding 0 = the scene to trace, the rest = plain buffers
        var bs = stackalloc VkDescriptorSetLayoutBinding[BINDINGS]; for (uint b = 0; b < BINDINGS; b++) bs[b] = new() { binding = b, descriptorCount = 1, descriptorType = b == 0 ? VK_DESCRIPTOR_TYPE_ACCELERATION_STRUCTURE_KHR : VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, stageFlags = VK_SHADER_STAGE_COMPUTE_BIT };
        var sl = new VkDescriptorSetLayoutCreateInfo { sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO, bindingCount = BINDINGS, pBindings = bs }; ulong slh; Ck(vkCreateDescriptorSetLayout(dev, &sl, null, &slh), "describe the shader inputs"); setLayout = slh;
        var pcr = new VkPushConstantRange { stageFlags = VK_SHADER_STAGE_COMPUTE_BIT, size = 96 }; var pli = new VkPipelineLayoutCreateInfo { sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO, setLayoutCount = 1, pSetLayouts = &slh, pushConstantRangeCount = 1, pPushConstantRanges = &pcr }; ulong pl; Ck(vkCreatePipelineLayout(dev, &pli, null, &pl), "describe the shader inputs"); layout = pl;
        var sz = stackalloc VkDescriptorPoolSize[2]; sz[0] = new() { type = VK_DESCRIPTOR_TYPE_ACCELERATION_STRUCTURE_KHR, descriptorCount = 1 }; sz[1] = new() { type = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, descriptorCount = BINDINGS };
        var dpi = new VkDescriptorPoolCreateInfo { sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO, maxSets = 1, poolSizeCount = 2, pPoolSizes = sz }; ulong dp; Ck(vkCreateDescriptorPool(dev, &dpi, null, &dp), "make a descriptor pool");
        var dai = new VkDescriptorSetAllocateInfo { sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, descriptorPool = dp, descriptorSetCount = 1, pSetLayouts = &slh }; ulong ds2; Ck(vkAllocateDescriptorSets(dev, &dai, &ds2), "make a descriptor set"); descSet = ds2;
    }

    public Buf Make(ulong size, bool host = false) {
        size = Math.Max(size, 16) + 15 & ~15ul; var b = new Buf { size = size };
        var ci = new VkBufferCreateInfo { sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO, size = size, usage = VK_BUFFER_USAGE_STORAGE_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_SRC_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT | VK_BUFFER_USAGE_SHADER_DEVICE_ADDRESS_BIT | VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_BUILD_INPUT_READ_ONLY_BIT_KHR | VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_STORAGE_BIT_KHR };
        ulong h; Ck(vkCreateBuffer(dev, &ci, null, &h), "make a buffer"); b.h = h; VkMemoryRequirements rq; vkGetBufferMemoryRequirements(dev, h, &rq);
        uint want = host ? VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT | VK_MEMORY_PROPERTY_HOST_CACHED_BIT : VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT; int type = -1; fixed (VkPhysicalDeviceMemoryProperties* m = &memProps) { var ty = &m->memoryTypes_0; for (int i = 0; i < m->memoryTypeCount && type < 0; i++) if ((rq.memoryTypeBits >> i & 1) != 0 && (ty[i].propertyFlags & want) == want) type = i; }
        var fl = new VkMemoryAllocateFlagsInfo { sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_FLAGS_INFO, flags = VK_MEMORY_ALLOCATE_DEVICE_ADDRESS_BIT }; var ai = new VkMemoryAllocateInfo { sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO, pNext = &fl, allocationSize = rq.size, memoryTypeIndex = (uint)type };
        ulong mem; Ck(vkAllocateMemory(dev, &ai, null, &mem), $"reserve {size >> 20} MB"); b.mem = mem; Ck(vkBindBufferMemory(dev, h, mem, 0), "bind memory"); if (host) { void* p; Ck(vkMapMemory(dev, mem, 0, size, 0, &p), "map memory"); b.map = p; } else used += rq.size;
        var bi = new VkBufferDeviceAddressInfo { sType = VK_STRUCTURE_TYPE_BUFFER_DEVICE_ADDRESS_INFO, buffer = h }; b.addr = vkGetBufferDeviceAddress(dev, &bi); scene?.Add(b); return b;
    }
    // While a renderer stays open for one film after another, what belongs to a film is
    // remembered here, and all of it is given back before the next one comes.
    public List<Buf> scene; readonly List<ulong> sceneShapes = [];
    public void Leave(params Buf[] keep) {
        foreach (var h in sceneShapes) vkDestroyAccelerationStructureKHR(dev, h, null); sceneShapes.Clear();
        if (scene == null) return; foreach (var b in scene) if (b != stage && !keep.Contains(b)) Free(b); scene.Clear();
    }
    public void Free(Buf b) { if (b == null || b.h == 0) return; vkDestroyBuffer(dev, b.h, null); vkFreeMemory(dev, b.mem, null); if (b.map == null) used -= b.size; b.h = 0; }
    public void Begin() { var bi = new VkCommandBufferBeginInfo { sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO, flags = 1 }; Ck(vkBeginCommandBuffer(cmd, &bi), "begin"); }
    public void End() {
        Ck(vkEndCommandBuffer(cmd), "end"); nint c = cmd; ulong f = fence; var si = new VkSubmitInfo { sType = VK_STRUCTURE_TYPE_SUBMIT_INFO, commandBufferCount = 1, pCommandBuffers = &c }; var t = System.Diagnostics.Stopwatch.StartNew(); Ck(vkQueueSubmit(queue, 1, &si, f), "submit work");
        Ck(vkWaitForFences(dev, 1, &f, 1, 60_000_000_000), "finish the work"); Ck(vkResetFences(dev, 1, &f), "reset"); lastMs = t.Elapsed.TotalMilliseconds;
    }
    public void Barrier() { var m = new VkMemoryBarrier { sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER, srcAccessMask = 0x18000, dstAccessMask = 0x18000 }; vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, 0, 1, &m, 0, null, 0, null); }
    public void ComputeBarrier() { var m = new VkMemoryBarrier { sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER, srcAccessMask = 0x18000, dstAccessMask = 0x18000 }; vkCmdPipelineBarrier(cmd, 0x0800u, 0x0800u, 0, 1, &m, 0, null, 0, null); }
    public void Copy(Buf a, Buf b, ulong n, ulong from = 0, ulong to = 0) { var r = new VkBufferCopy { srcOffset = from, dstOffset = to, size = n }; vkCmdCopyBuffer(cmd, a.h, b.h, 1, &r); }
    Buf stage;
    public Buf Upload<T>(ReadOnlySpan<T> d) where T : unmanaged { var b = Make((ulong)d.Length * (ulong)sizeof(T)); Write(b, d); return b; }
    public void Write<T>(Buf b, ReadOnlySpan<T> d, ulong at = 0) where T : unmanaged { // in 32 MB pieces, to stay light on system memory
        stage ??= Make(32 << 20, true); var bytes = MemoryMarshal.AsBytes(d.Length <= int.MaxValue / sizeof(T) ? d : throw new Exception("mesh too large")); int o = 0;
        while (o < bytes.Length) { int n = Math.Min(bytes.Length - o, 32 << 20); bytes.Slice(o, n).CopyTo(new Span<byte>(stage.map, n)); Begin(); Copy(stage, b, (ulong)n, 0, at + (ulong)o); End(); o += n; }
    }
    public void Read<T>(Buf b, Span<T> d, ulong at = 0) where T : unmanaged { stage ??= Make(32 << 20, true); var bytes = MemoryMarshal.AsBytes(d); int o = 0; while (o < bytes.Length) { int n = Math.Min(bytes.Length - o, 32 << 20); Begin(); Barrier(); Copy(b, stage, (ulong)n + 3 & ~3ul, at + (ulong)o); End(); new Span<byte>(stage.map, n).CopyTo(bytes[o..]); o += n; } }
    public void Bind(int slot, Buf b) { var i = new VkDescriptorBufferInfo { buffer = b.h, range = b.size }; var w = new VkWriteDescriptorSet { sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, dstSet = descSet, dstBinding = (uint)slot, descriptorCount = 1, descriptorType = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, pBufferInfo = &i }; vkUpdateDescriptorSets(dev, 1, &w, 0, null); }
    public void Bind(Accel a) { ulong h = a.h; var x = new VkWriteDescriptorSetAccelerationStructureKHR { sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET_ACCELERATION_STRUCTURE_KHR, accelerationStructureCount = 1, pAccelerationStructures = &h }; var w = new VkWriteDescriptorSet { sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, pNext = &x, dstSet = descSet, descriptorCount = 1, descriptorType = VK_DESCRIPTOR_TYPE_ACCELERATION_STRUCTURE_KHR }; vkUpdateDescriptorSets(dev, 1, &w, 0, null); }
    public Pipe Shader(string spv) {
        var code = File.ReadAllBytes(spv); fixed (byte* p = code) { var mi = new VkShaderModuleCreateInfo { sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO, codeSize = (nuint)code.Length, pCode = (uint*)p }; ulong m; Ck(vkCreateShaderModule(dev, &mi, null, &m), "load " + spv);
            var ci = new VkComputePipelineCreateInfo { sType = VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO, layout = layout }; ci.stage = new() { sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO, stage = VK_SHADER_STAGE_COMPUTE_BIT, module = m, pName = S("main") }; ulong h; var t = System.Diagnostics.Stopwatch.StartNew(); Ck(vkCreateComputePipelines(dev, 0, 1, &ci, null, &h), "compile " + spv);
            if (Environment.GetEnvironmentVariable("EIDOLON_TIMES") != null) Console.Error.WriteLine($"{Path.GetFileName(spv)} ready in {t.Elapsed.TotalSeconds:0.0} s");
            return new Pipe { h = h }; }
    }
    public void Dispatch<T>(Pipe p, T push, int x, int y, int z = 1) where T : unmanaged { ulong s = descSet; vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, p.h); vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &s, 0, null); vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_COMPUTE_BIT, 0, (uint)sizeof(T), &push); vkCmdDispatch(cmd, (uint)x, (uint)y, (uint)z); }
    public void Fill(Buf b, uint v) => vkCmdFillBuffer(cmd, b.h, 0, b.size, v);

    ulong MakeAS(uint type, ulong size, out Buf buf, out ulong addr) {
        buf = Make(size); var ci = new VkAccelerationStructureCreateInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_CREATE_INFO_KHR, buffer = buf.h, size = size, type = type }; ulong h; Ck(vkCreateAccelerationStructureKHR(dev, &ci, null, &h), "make a ray tracing structure");
        var di = new VkAccelerationStructureDeviceAddressInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_DEVICE_ADDRESS_INFO_KHR, accelerationStructure = h }; addr = vkGetAccelerationStructureDeviceAddressKHR(dev, &di); if (scene != null) sceneShapes.Add(h); return h;
    }
    ulong qpool;
    /// Builds the ray tracing structure of one mesh. Static meshes are compacted; moving ones are rebuilt in place every frame.
    public Accel Blas(Buf verts, int nv, Buf index, int nt, bool moving = false, Accel old = null) {
        var g = new VkAccelerationStructureGeometryKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR, geometryType = VK_GEOMETRY_TYPE_TRIANGLES_KHR, flags = VK_GEOMETRY_OPAQUE_BIT_KHR };
        g.geometry.triangles = new() { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_TRIANGLES_DATA_KHR, vertexFormat = VK_FORMAT_R32G32B32_SFLOAT, vertexStride = 16, maxVertex = (uint)nv - 1, indexType = VK_INDEX_TYPE_UINT32 }; g.geometry.triangles.vertexData.deviceAddress = verts.addr; g.geometry.triangles.indexData.deviceAddress = index.addr;
        var b = new VkAccelerationStructureBuildGeometryInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR, type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR | (moving ? 0 : VK_BUILD_ACCELERATION_STRUCTURE_ALLOW_COMPACTION_BIT_KHR), geometryCount = 1, pGeometries = &g };
        uint n = (uint)nt; var sz = new VkAccelerationStructureBuildSizesInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR }; vkGetAccelerationStructureBuildSizesKHR(dev, VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR, &b, &n, &sz);
        var a = old ?? new Accel(); if (old == null) { a.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, sz.accelerationStructureSize, out a.buf, out a.addr); a.scratch = Make(sz.buildScratchSize + scratchAlign); }
        b.dstAccelerationStructure = a.h; b.scratchData.deviceAddress = a.scratch.addr + scratchAlign - 1 & ~(scratchAlign - 1); var r = new VkAccelerationStructureBuildRangeInfoKHR { primitiveCount = n }; var pr = &r;
        if (moving) { vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); return a; }
        if (qpool == 0) { var qi = new VkQueryPoolCreateInfo { sType = VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO, queryType = VK_QUERY_TYPE_ACCELERATION_STRUCTURE_COMPACTED_SIZE_KHR, queryCount = 1 }; ulong q; Ck(vkCreateQueryPool(dev, &qi, null, &q), "make a query"); qpool = q; }
        Begin(); vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); vkCmdResetQueryPool(cmd, qpool, 0, 1); ulong h = a.h; vkCmdWriteAccelerationStructuresPropertiesKHR(cmd, 1, &h, VK_QUERY_TYPE_ACCELERATION_STRUCTURE_COMPACTED_SIZE_KHR, qpool, 0); End(); Free(a.scratch); a.scratch = null;
        ulong cs; Ck(vkGetQueryPoolResults(dev, qpool, 0, 1, 8, &cs, 8, 1 | 2), "read the compacted size"); var c = new Accel(); c.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, cs, out c.buf, out c.addr);
        Begin(); var ci = new VkCopyAccelerationStructureInfoKHR { sType = VK_STRUCTURE_TYPE_COPY_ACCELERATION_STRUCTURE_INFO_KHR, src = a.h, dst = c.h, mode = VK_COPY_ACCELERATION_STRUCTURE_MODE_COMPACT_KHR }; vkCmdCopyAccelerationStructureKHR(cmd, &ci); End(); vkDestroyAccelerationStructureKHR(dev, a.h, null); Free(a.buf); return c;
    }
    /// A moving shape that arrives as loose triangles made on the graphics card itself (three corners each, no index list). Call between Begin and End.
    public Accel Soup(Buf verts, ulong at, int nt, int most, Accel old = null) {
        var g = new VkAccelerationStructureGeometryKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR, geometryType = VK_GEOMETRY_TYPE_TRIANGLES_KHR, flags = VK_GEOMETRY_OPAQUE_BIT_KHR };
        g.geometry.triangles = new() { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_TRIANGLES_DATA_KHR, vertexFormat = VK_FORMAT_R32G32B32_SFLOAT, vertexStride = 16, maxVertex = (uint)most * 3 - 1, indexType = VK_INDEX_TYPE_NONE_KHR }; g.geometry.triangles.vertexData.deviceAddress = verts.addr + at;
        var b = new VkAccelerationStructureBuildGeometryInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR, type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR, geometryCount = 1, pGeometries = &g };
        uint n = (uint)most; var sz = new VkAccelerationStructureBuildSizesInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR }; var a = old;
        if (a == null) { vkGetAccelerationStructureBuildSizesKHR(dev, VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR, &b, &n, &sz); a = new Accel(); a.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, sz.accelerationStructureSize, out a.buf, out a.addr); a.scratch = Make(sz.buildScratchSize + scratchAlign); }
        b.dstAccelerationStructure = a.h; b.scratchData.deviceAddress = a.scratch.addr + scratchAlign - 1 & ~(scratchAlign - 1); var r = new VkAccelerationStructureBuildRangeInfoKHR { primitiveCount = (uint)Math.Max(1, nt) }; var pr = &r; vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); return a;
    }
    /// A moving mesh with an index list whose size may change from moment to moment. Call between Begin and End.
    public Accel Soup2(Buf verts, int nv, Buf index, int nt, int most, Accel old = null) {
        var g = new VkAccelerationStructureGeometryKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR, geometryType = VK_GEOMETRY_TYPE_TRIANGLES_KHR, flags = VK_GEOMETRY_OPAQUE_BIT_KHR };
        g.geometry.triangles = new() { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_TRIANGLES_DATA_KHR, vertexFormat = VK_FORMAT_R32G32B32_SFLOAT, vertexStride = 16, maxVertex = (uint)nv - 1, indexType = VK_INDEX_TYPE_UINT32 }; g.geometry.triangles.vertexData.deviceAddress = verts.addr; g.geometry.triangles.indexData.deviceAddress = index.addr;
        var b = new VkAccelerationStructureBuildGeometryInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR, type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_BUILD_BIT_KHR, geometryCount = 1, pGeometries = &g };
        uint n = (uint)most; var sz = new VkAccelerationStructureBuildSizesInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR }; var a = old;
        if (a == null) { vkGetAccelerationStructureBuildSizesKHR(dev, VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR, &b, &n, &sz); a = new Accel(); a.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, sz.accelerationStructureSize, out a.buf, out a.addr); a.scratch = Make(sz.buildScratchSize + scratchAlign); }
        b.dstAccelerationStructure = a.h; b.scratchData.deviceAddress = a.scratch.addr + scratchAlign - 1 & ~(scratchAlign - 1); var r = new VkAccelerationStructureBuildRangeInfoKHR { primitiveCount = (uint)Math.Max(1, nt) }; var pr = &r; vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); return a;
    }
    /// The card draws strands as round cones by itself when this is true.
    public readonly bool roundStrands;
    [StructLayout(LayoutKind.Sequential)] struct StrandFeatures { public uint sType; public void* pNext; public uint spheres, strands; }
    [StructLayout(LayoutKind.Sequential)] struct StrandData {
        public uint sType; public void* pNext; public uint pointFormat; public ulong points, pointStride; public uint radiusFormat; public ulong radii, radiusStride;
        public uint indexType; public ulong index, indexStride; public uint indexing, caps;
    }
    /// Strands as round cones: each point is x, y, z and radius, and each index joins a point to the next. Call between Begin and End.
    public Accel StrandBlas(Buf points, Buf index, int segments, Accel old = null) {
        var d = new StrandData { sType = 1000429009, pointFormat = VK_FORMAT_R32G32B32_SFLOAT, points = points.addr, pointStride = 16, radiusFormat = 100, radii = points.addr + 12, radiusStride = 16, indexType = VK_INDEX_TYPE_UINT32, index = index.addr, indexStride = 4, indexing = 1, caps = 1 };
        var g = new VkAccelerationStructureGeometryKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR, pNext = &d, geometryType = 1000429005, flags = VK_GEOMETRY_OPAQUE_BIT_KHR };
        var b = new VkAccelerationStructureBuildGeometryInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR, type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR, geometryCount = 1, pGeometries = &g };
        uint n = (uint)segments; var sz = new VkAccelerationStructureBuildSizesInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR }; var a = old;
        if (a == null) { vkGetAccelerationStructureBuildSizesKHR(dev, VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR, &b, &n, &sz); a = new Accel(); a.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR, sz.accelerationStructureSize, out a.buf, out a.addr); a.scratch = Make(sz.buildScratchSize + scratchAlign); }
        b.dstAccelerationStructure = a.h; b.scratchData.deviceAddress = a.scratch.addr + scratchAlign - 1 & ~(scratchAlign - 1); var r = new VkAccelerationStructureBuildRangeInfoKHR { primitiveCount = n }; var pr = &r; vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); return a;
    }
    /// The top level: 64 bytes per instance (3x4 matrix, custom index | mask, flags, address). Call between Begin and End.
    public Accel Tlas(Buf instances, int count, Accel old = null) {
        var g = new VkAccelerationStructureGeometryKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR, geometryType = VK_GEOMETRY_TYPE_INSTANCES_KHR, flags = VK_GEOMETRY_OPAQUE_BIT_KHR }; g.geometry.instances = new() { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_INSTANCES_DATA_KHR }; g.geometry.instances.data.deviceAddress = instances.addr;
        var b = new VkAccelerationStructureBuildGeometryInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR, type = VK_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL_KHR, flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR, geometryCount = 1, pGeometries = &g };
        uint n = (uint)count; var sz = new VkAccelerationStructureBuildSizesInfoKHR { sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR }; vkGetAccelerationStructureBuildSizesKHR(dev, VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR, &b, &n, &sz);
        var a = old; if (a == null) { a = new Accel { cap = count }; a.h = MakeAS(VK_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL_KHR, sz.accelerationStructureSize, out a.buf, out a.addr); a.scratch = Make(sz.buildScratchSize + scratchAlign); }
        b.dstAccelerationStructure = a.h; b.scratchData.deviceAddress = a.scratch.addr + scratchAlign - 1 & ~(scratchAlign - 1); var r = new VkAccelerationStructureBuildRangeInfoKHR { primitiveCount = n }; var pr = &r; vkCmdBuildAccelerationStructuresKHR(cmd, 1, &b, &pr); Barrier(); return a;
    }
}
