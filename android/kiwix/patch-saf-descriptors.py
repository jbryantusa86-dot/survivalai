#!/usr/bin/env python3
"""Patch pinned libzim 9.8.2 for Android Storage Access Framework descriptors.

The public fd constructor must not reopen /dev/fd/N under Android SELinux.
Keep an owned CLOEXEC duplicate for the lifetime of FilePart. Direct-access
index paths refer to that duplicate, never the caller's soon-closed fd.
The Xapian index reader receives another duplicate, not a pathname reopen.
Exact anchors fail closed if upstream source changes.
"""
from pathlib import Path
import sys

root = Path(sys.argv[1])
def edit(path, replacements):
    p = root / path
    s = p.read_text()
    for old, new in replacements:
        if s.count(old) != 1:
            raise RuntimeError(f"{path}: expected one exact upstream anchor: {old!r}")
        s = s.replace(old, new)
    p.write_text(s)

edit("src/fs_unix.h", [
    ("    static FD    openFile(path_t filepath);",
     """    static FD    openFile(path_t filepath);
#ifdef __ANDROID__
    static FD    duplicateFile(int fd);
#endif"""),
])
edit("src/fs_unix.cpp", [
    ("#include <stdexcept>", "#include <stdexcept>\n#include <climits>\n#include <cstdlib>"),
    ("FD FS::openFile(path_t filepath)\n{\n  int fd = open(filepath.c_str(), O_RDONLY);",
     """#ifdef __ANDROID__
FD FS::duplicateFile(int fd)
{
  int owned;
  do { owned = fcntl(fd, F_DUPFD_CLOEXEC, 0); } while (owned < 0 && errno == EINTR);
  if (owned < 0) {
    throw std::runtime_error(std::string("Cannot duplicate authorized ZIM descriptor: ") + strerror(errno));
  }
  return FD(owned);
}
#endif

FD FS::openFile(path_t filepath)
{
#ifdef __ANDROID__
  // libzim generates these internal direct-access paths for its Xapian indexes.
  // Reuse the held descriptor, rather than reopening through procfs/devfs.
  const std::string prefix = "/dev/fd/";
  if (filepath.compare(0, prefix.size(), prefix) == 0) {
    const std::string number = filepath.substr(prefix.size());
    if (number.empty() || number.find_first_not_of("0123456789") != std::string::npos)
      throw std::runtime_error("Invalid internal descriptor path");
    errno = 0;
    char* end = nullptr;
    long fd = std::strtol(number.c_str(), &end, 10);
    if (errno || !end || *end || fd < 0 || fd > INT_MAX)
      throw std::runtime_error("Invalid internal descriptor number");
    return duplicateFile(static_cast<int>(fd));
  }
#endif
  int fd = open(filepath.c_str(), O_RDONLY);"""),
])
edit("src/file_part.h", [
    ("""        m_filename(filename),
        m_fhandle(std::make_shared<FS::FD>(FS::openFile(filename))),""",
     """        m_fhandle(std::make_shared<FS::FD>(FS::openFile(filename))),
        m_filename(filename),"""),
    ("""    explicit FilePart(int fd) :
        FilePart(getFilePathFromFD(fd)) {}

    explicit FilePart(FdInput fdInput):
        m_filename(getFilePathFromFD(fdInput.fd)),
        m_fhandle(std::make_shared<FS::FD>(FS::openFile(m_filename))),
        m_offset(fdInput.offset),
        m_size(fdInput.size) {}""",
     """#ifdef __ANDROID__
    explicit FilePart(int fd) :
        m_fhandle(std::make_shared<FS::FD>(FS::duplicateFile(fd))),
        m_filename(getFilePathFromFD(m_fhandle->getNativeHandle())),
        m_offset(0),
        m_size(m_fhandle->getSize()) {}

    explicit FilePart(FdInput fdInput):
        m_fhandle(std::make_shared<FS::FD>(FS::duplicateFile(fdInput.fd))),
        m_filename(getFilePathFromFD(m_fhandle->getNativeHandle())),
        m_offset(fdInput.offset),
        m_size(fdInput.size) {}
#else
    explicit FilePart(int fd) :
        FilePart(getFilePathFromFD(fd)) {}

    explicit FilePart(FdInput fdInput):
        m_fhandle(std::make_shared<FS::FD>(FS::openFile(getFilePathFromFD(fdInput.fd)))),
        m_filename(getFilePathFromFD(fdInput.fd)),
        m_offset(fdInput.offset),
        m_size(fdInput.size) {}
#endif"""),
    ("""    const std::string m_filename;
    FDSharedPtr m_fhandle;""",
     """    FDSharedPtr m_fhandle;
    const std::string m_filename;"""),
])
print("Applied Android SAF descriptor ownership and Xapian direct-access fix.")
