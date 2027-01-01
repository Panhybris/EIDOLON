// Native reference for particles.eid. Keep outputs live through every timed call.
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>

constexpr int count = 32769, steps = 384;
alignas(64) double displacement[count], velocity[count], energy[count];

void reset(int n) {
    for (int i = 0; i < n; ++i) {
        displacement[i] = i * 0.000125 - 2.0;
        velocity[i] = 0.5 - i * 0.00003125;
        energy[i] = 0.0;
    }
}

void advance(int n, int turns, double damping, double gain) {
    int start = 0;
#ifdef TILED
    // Same 32-element time blocking as the compiler, as a second control.
    for (; start + 32 <= n; start += 32) {
        double x[32], v[32];
        for (int i = 0; i < 32; ++i) {
            x[i] = displacement[start+i];
            v[i] = velocity[start+i];
        }
        for (int frame = 0; frame < turns; ++frame) {
            for (int i = 0; i < 32; ++i) {
                v[i] = v[i] * damping - x[i] * gain;
                x[i] += v[i] * 0.125;
            }
        }
        for (int i = 0; i < 32; ++i) {
            displacement[start+i] = x[i];
            velocity[start+i] = v[i];
        }
    }
#endif
    for (int frame = 0; frame < turns; ++frame) {
        for (int i = start; i < n; ++i) {
            velocity[i] = velocity[i] * damping - displacement[i] * gain;
            displacement[i] += velocity[i] * 0.125;
        }
    }
}

void measure(int n) {
    for (int i = 0; i < n; ++i) {
        const double x = displacement[i], v = velocity[i];
        energy[i] = std::sqrt(x*x + v*v);
    }
}

uint32_t checksum(const double *data) {
    uint32_t h = 2166136261u;
    const auto *bytes = reinterpret_cast<const unsigned char *>(data);
    for (size_t i = 0; i < sizeof(double)*count; ++i) h = (h ^ bytes[i])*16777619u;
    return h;
}

int main() {
    using clock = std::chrono::steady_clock;
    using ms = std::chrono::duration<double, std::milli>;
    // Calls are indirect so identical writes on successive passes cannot be elided.
    void (*volatile runMeasure)(int) = measure;
    for (int round = -2; round < 3; ++round) {
        reset(count);
        auto t0 = clock::now();
        advance(count, steps, 0.9995, 0.00025);
        auto t1 = clock::now();
        for (int j = 0; j < steps; ++j) runMeasure(count);
        auto t2 = clock::now();
        if (round >= 0)
            std::printf("%.8f %.8f %u %u %u\n", ms(t1-t0).count(), ms(t2-t1).count(),
                        checksum(displacement), checksum(velocity), checksum(energy));
    }
}
