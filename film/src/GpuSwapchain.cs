// Native Win32 Vulkan Swapchain (VK_KHR_surface + VK_KHR_win32_surface + VK_KHR_swapchain).
// Pure P/Invoke via vkGetInstanceProcAddr / vkGetDeviceProcAddr — zero external NuGet dependencies.
using System.Runtime.InteropServices;
using static EidolonFilm.Vk;

namespace EidolonFilm;

public unsafe partial class Gpu {
    [StructLayout(LayoutKind.Sequential)] struct VkWin32SurfaceCreateInfoKHR { public uint sType; public nint pNext; public uint flags; public nint hinstance; public nint hwnd; }
    [StructLayout(LayoutKind.Sequential)] struct VkExtent2D { public uint width, height; }
    [StructLayout(LayoutKind.Sequential)] struct VkSurfaceCapabilitiesKHR {
        public uint minImageCount, maxImageCount;
        public VkExtent2D currentExtent, minImageExtent, maxImageExtent;
        public uint maxImageArrayLayers, supportedTransforms, currentTransform, supportedCompositeAlpha, supportedUsageFlags;
    }
    [StructLayout(LayoutKind.Sequential)] struct VkSwapchainCreateInfoKHR {
        public uint sType; public nint pNext; public uint flags;
        public ulong surface;
        public uint minImageCount, imageFormat, imageColorSpace;
        public VkExtent2D imageExtent;
        public uint imageArrayLayers, imageUsage, imageSharingMode, queueFamilyIndexCount;
        public uint* pQueueFamilyIndices;
        public uint preTransform, compositeAlpha, presentMode, clipped;
        public ulong oldSwapchain;
    }
    [StructLayout(LayoutKind.Sequential)] struct VkSemaphoreCreateInfo { public uint sType; public nint pNext; public uint flags; }
    [StructLayout(LayoutKind.Sequential)] struct VkPresentInfoKHR {
        public uint sType; public nint pNext;
        public uint waitSemaphoreCount; public ulong* pWaitSemaphores;
        public uint swapchainCount; public ulong* pSwapchains;
        public uint* pImageIndices; public int* pResults;
    }
    [StructLayout(LayoutKind.Sequential)] struct VkImageSubresourceRange { public uint aspectMask, baseMipLevel, levelCount, baseArrayLayer, layerCount; }
    [StructLayout(LayoutKind.Sequential)] struct VkImageMemoryBarrier {
        public uint sType; public nint pNext;
        public uint srcAccessMask, dstAccessMask, oldLayout, newLayout, srcQueueFamilyIndex, dstQueueFamilyIndex;
        public ulong image; public VkImageSubresourceRange subresourceRange;
    }
    [StructLayout(LayoutKind.Sequential)] struct VkImageSubresourceLayers { public uint aspectMask, mipLevel, baseArrayLayer, layerCount; }
    [StructLayout(LayoutKind.Sequential)] struct VkBufferImageCopy {
        public ulong bufferOffset; public uint bufferRowLength, bufferImageHeight;
        public VkImageSubresourceLayers imageSubresource;
        public int ox, oy, oz; public uint ew, eh, ed;
    }
    [StructLayout(LayoutKind.Sequential)] struct VkSubmitInfoSw {
        public uint sType; public nint pNext;
        public uint waitSemaphoreCount; public ulong* pWaitSemaphores; public uint* pWaitDstStageMask;
        public uint commandBufferCount; public nint* pCommandBuffers;
        public uint signalSemaphoreCount; public ulong* pSignalSemaphores;
    }

    delegate int FnCreateWin32Surface(nint inst, VkWin32SurfaceCreateInfoKHR* ci, nint alloc, ulong* surf);
    delegate int FnGetSurfaceCaps(nint phys, ulong surf, VkSurfaceCapabilitiesKHR* caps);
    delegate int FnCreateSwapchain(nint dev, VkSwapchainCreateInfoKHR* ci, nint alloc, ulong* sc);
    delegate void FnDestroySwapchain(nint dev, ulong sc, nint alloc);
    delegate int FnGetSwapchainImages(nint dev, ulong sc, uint* count, ulong* images);
    delegate int FnAcquireNext(nint dev, ulong sc, ulong timeout, ulong sem, ulong fence, uint* idx);
    delegate int FnQueuePresent(nint queue, VkPresentInfoKHR* pi);
    delegate int FnCreateSemaphore(nint dev, VkSemaphoreCreateInfo* ci, nint alloc, ulong* sem);
    delegate void FnCmdImageBarrier(nint cmd, uint srcStage, uint dstStage, uint flags, uint mb, nint pmb, uint bmb, nint pbmb, uint imb, VkImageMemoryBarrier* pimb);
    delegate void FnCmdCopyBufToImg(nint cmd, ulong buf, ulong img, uint layout, uint cnt, VkBufferImageCopy* regs);
    delegate int FnQueueSubmitSw(nint q, uint cnt, VkSubmitInfoSw* si, ulong fence);
    delegate int FnBeginCmd(nint cmd, VkCommandBufferBeginInfo* bi);
    delegate int FnEndCmd(nint cmd);
    delegate int FnWaitFences(nint dev, uint cnt, ulong* f, uint all, ulong timeout);
    delegate int FnResetFences(nint dev, uint cnt, ulong* f);

    [DllImport("vulkan-1")] static extern nint vkGetDeviceProcAddr(nint dev, byte* name);

    FnCreateWin32Surface pCreateSurf;
    FnGetSurfaceCaps pGetCaps;
    FnCreateSwapchain pCreateSc;
    FnDestroySwapchain pDestroySc;
    FnGetSwapchainImages pGetScImgs;
    FnAcquireNext pAcquire;
    FnQueuePresent pPresent;
    FnCreateSemaphore pCreateSem;
    FnCmdImageBarrier pImgBarrier;
    FnCmdCopyBufToImg pCopyBufImg;
    FnQueueSubmitSw pSubmitSw;
    FnBeginCmd pBeginCmd;
    FnEndCmd pEndCmd;
    FnWaitFences pWaitFences;
    FnResetFences pResetFences;

    ulong swSurface, swChain, swSemAcq, swSemDone;
    ulong[] swImages;
    Buf swStage;
    int swW, swH;

    T Proc<T>(bool device, string name) where T : Delegate {
        nint p = device ? vkGetDeviceProcAddr(dev, S(name)) : vkGetInstanceProcAddr(inst, S(name));
        return p == 0 ? null : Marshal.GetDelegateForFunctionPointer<T>(p);
    }

    public bool InitSwapchain(nint hwnd, nint hinst, int w, int h) {
        if (!OperatingSystem.IsWindows() || hwnd == 0) return false;
        pCreateSurf = Proc<FnCreateWin32Surface>(false, "vkCreateWin32SurfaceKHR");
        pGetCaps = Proc<FnGetSurfaceCaps>(false, "vkGetPhysicalDeviceSurfaceCapabilitiesKHR");
        pCreateSc = Proc<FnCreateSwapchain>(true, "vkCreateSwapchainKHR");
        pDestroySc = Proc<FnDestroySwapchain>(true, "vkDestroySwapchainKHR");
        pGetScImgs = Proc<FnGetSwapchainImages>(true, "vkGetSwapchainImagesKHR");
        pAcquire = Proc<FnAcquireNext>(true, "vkAcquireNextImageKHR");
        pPresent = Proc<FnQueuePresent>(true, "vkQueuePresentKHR");
        pCreateSem = Proc<FnCreateSemaphore>(true, "vkCreateSemaphore");
        pImgBarrier = Proc<FnCmdImageBarrier>(true, "vkCmdPipelineBarrier");
        pCopyBufImg = Proc<FnCmdCopyBufToImg>(true, "vkCmdCopyBufferToImage");
        pSubmitSw = Proc<FnQueueSubmitSw>(true, "vkQueueSubmit");
        pBeginCmd = Proc<FnBeginCmd>(true, "vkBeginCommandBuffer");
        pEndCmd = Proc<FnEndCmd>(true, "vkEndCommandBuffer");
        pWaitFences = Proc<FnWaitFences>(true, "vkWaitForFences");
        pResetFences = Proc<FnResetFences>(true, "vkResetFences");
        if (pCreateSurf == null || pCreateSc == null || pPresent == null || pAcquire == null) return false;

        var sci = new VkWin32SurfaceCreateInfoKHR { sType = 1000009000u, hinstance = hinst, hwnd = hwnd };
        ulong sf;
        if (pCreateSurf(inst, &sci, 0, &sf) != 0) return false;
        swSurface = sf;

        var semCi = new VkSemaphoreCreateInfo { sType = 9u };
        ulong s1, s2;
        if (pCreateSem(dev, &semCi, 0, &s1) != 0 || pCreateSem(dev, &semCi, 0, &s2) != 0) return false;
        swSemAcq = s1; swSemDone = s2;
        return RecreateSwapchain(w, h);
    }

    bool RecreateSwapchain(int w, int h) {
        VkSurfaceCapabilitiesKHR caps;
        if (pGetCaps(phys, swSurface, &caps) != 0) return false;
        uint cw = caps.currentExtent.width != 0xFFFFFFFFu ? caps.currentExtent.width : (uint)Math.Clamp(w, (int)caps.minImageExtent.width, (int)caps.maxImageExtent.width);
        uint ch = caps.currentExtent.height != 0xFFFFFFFFu ? caps.currentExtent.height : (uint)Math.Clamp(h, (int)caps.minImageExtent.height, (int)caps.maxImageExtent.height);
        if (cw == 0 || ch == 0) return false;
        uint minImg = Math.Max(2u, caps.minImageCount);
        if (caps.maxImageCount > 0) minImg = Math.Min(minImg, caps.maxImageCount);
        ulong old = swChain;
        var ci = new VkSwapchainCreateInfoKHR {
            sType = 1000001000u, surface = swSurface, minImageCount = minImg,
            imageFormat = 44u, // VK_FORMAT_B8G8R8A8_UNORM
            imageColorSpace = 0u,
            imageExtent = new VkExtent2D { width = cw, height = ch },
            imageArrayLayers = 1u,
            imageUsage = 0x10u | 0x02u, // COLOR_ATTACHMENT | TRANSFER_DST
            imageSharingMode = 0u,
            preTransform = caps.currentTransform,
            compositeAlpha = 1u, // OPAQUE
            presentMode = 2u, // FIFO (vsync clean, driver fallback safe)
            clipped = 1u,
            oldSwapchain = old
        };
        ulong sc;
        if (pCreateSc(dev, &ci, 0, &sc) != 0) return false;
        if (old != 0) pDestroySc(dev, old, 0);
        swChain = sc;
        swW = (int)cw; swH = (int)ch;
        uint n = 0;
        pGetScImgs(dev, sc, &n, null);
        swImages = new ulong[n];
        fixed (ulong* p = swImages) pGetScImgs(dev, sc, &n, p);
        ulong need = (ulong)w * (ulong)h * 4ul;
        if (swStage == null || swStage.size < need) { Free(swStage); swStage = Make(need, true); }
        return true;
    }

    public bool PresentBgra(ReadOnlySpan<byte> bgra, int w, int h) {
        if (swChain == 0 || w <= 0 || h <= 0) return false;
        if (w != swW || h != swH) {
            if (!RecreateSwapchain(w, h)) return false;
        }
        ulong need = (ulong)(w * h * 4);
        if (swStage == null || swStage.size < need) { Free(swStage); swStage = Make(need, true); }
        bgra[..(int)need].CopyTo(new Span<byte>(swStage.map, (int)need));

        uint imgIdx = 0;
        int r = pAcquire(dev, swChain, 100_000_000ul, swSemAcq, 0, &imgIdx);
        if (r != 0 && r != 1000001003) { RecreateSwapchain(w, h); return false; }

        ulong img = swImages[imgIdx];
        var bi = new VkCommandBufferBeginInfo { sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO, flags = 1 };
        pBeginCmd(cmd, &bi);

        var b0 = new VkImageMemoryBarrier {
            sType = 45u, srcAccessMask = 0, dstAccessMask = 0x1000u,
            oldLayout = 0u, newLayout = 7u, // UNDEFINED -> TRANSFER_DST_OPTIMAL
            srcQueueFamilyIndex = ~0u, dstQueueFamilyIndex = ~0u,
            image = img, subresourceRange = new VkImageSubresourceRange { aspectMask = 1, levelCount = 1, layerCount = 1 }
        };
        pImgBarrier(cmd, 0x1000u, 0x1000u, 0, 0, 0, 0, 0, 1, &b0);

        var reg = new VkBufferImageCopy {
            imageSubresource = new VkImageSubresourceLayers { aspectMask = 1, layerCount = 1 },
            ew = (uint)Math.Min(w, swW), eh = (uint)Math.Min(h, swH), ed = 1
        };
        pCopyBufImg(cmd, swStage.h, img, 7u, 1, &reg);

        var b1 = new VkImageMemoryBarrier {
            sType = 45u, srcAccessMask = 0x1000u, dstAccessMask = 0,
            oldLayout = 7u, newLayout = 1000001002u, // TRANSFER_DST -> PRESENT_SRC_KHR
            srcQueueFamilyIndex = ~0u, dstQueueFamilyIndex = ~0u,
            image = img, subresourceRange = new VkImageSubresourceRange { aspectMask = 1, levelCount = 1, layerCount = 1 }
        };
        pImgBarrier(cmd, 0x1000u, 0x2000u, 0, 0, 0, 0, 0, 1, &b1);
        pEndCmd(cmd);

        nint cb = cmd; ulong ws = swSemAcq, ss = swSemDone, fe = fence; uint stage = 0x1000u;
        var si = new VkSubmitInfoSw {
            sType = 4u,
            waitSemaphoreCount = 1, pWaitSemaphores = &ws, pWaitDstStageMask = &stage,
            commandBufferCount = 1, pCommandBuffers = &cb,
            signalSemaphoreCount = 1, pSignalSemaphores = &ss
        };
        pSubmitSw(queue, 1, &si, fe);
        pWaitFences(dev, 1, &fe, 1, 5_000_000_000ul);
        pResetFences(dev, 1, &fe);

        ulong sc = swChain;
        var pi = new VkPresentInfoKHR {
            sType = 1000001001u, waitSemaphoreCount = 1, pWaitSemaphores = &ss,
            swapchainCount = 1, pSwapchains = &sc, pImageIndices = &imgIdx
        };
        int pr = pPresent(queue, &pi);
        if (pr == -1000001004 || pr == 1000001003) RecreateSwapchain(w, h);
        return true;
    }
}
