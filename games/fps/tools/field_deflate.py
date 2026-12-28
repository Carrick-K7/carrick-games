"""Offline gzip writer for the three starter meshes. No browser dependency."""
import ctypes as ct
import os
import sys


def write_gzip(payload):
    lib = ct.CDLL(os.environ.get("FPS_LIBDEFLATE", "libdeflate.so.0"))

    def bind(name, result, *types):
        function = getattr(lib, "libdeflate_" + name)
        function.argtypes = types
        function.restype = result
        return function

    pointer, size = ct.c_void_p, ct.c_size_t
    allocate = bind("alloc_compressor", pointer, ct.c_int)
    release = bind("free_compressor", None, pointer)
    bound = bind("gzip_compress_bound", size, pointer, size)
    encode = bind("gzip_compress", size, pointer, pointer, size, pointer, size)
    compressor = allocate(12)
    if not compressor:
        raise MemoryError("Cannot allocate the field mesh compressor")
    try:
        target = ct.create_string_buffer(bound(compressor, len(payload)))
        length = encode(compressor, payload, len(payload), target, len(target))
        if not length:
            raise RuntimeError("Cannot encode field mesh")
        return target.raw[:length]
    finally:
        release(compressor)


if __name__ == "__main__":
    length = int(sys.argv[1])
    payload = sys.stdin.buffer.read(length)
    if len(payload) != length:
        raise ValueError("Truncated input to field mesh writer")
    sys.stdout.buffer.write(write_gzip(payload))
