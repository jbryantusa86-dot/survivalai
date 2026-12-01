// Compile-only probe for the public libzim archive API. Not shipped in an APK.
#include <zim/archive.h>
#include <zim/item.h>
#include <cstdint>
#include <vector>
#include <stdexcept>

extern "C" int lastlight_probe_archive(int fd, std::int64_t length) noexcept {
    if (fd < 0 || length <= 0) return -1;
    try {
        std::vector<zim::FdInput> inputs;
        inputs.emplace_back(fd, 0, length);
        zim::Archive archive(inputs);
        auto item = archive.getMainEntry().getItem(true);
        return item.getPath().empty() ? -2 : 0;
    } catch (...) {
        return -3;
    }
}
