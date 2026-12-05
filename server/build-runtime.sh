#!/bin/sh
# Run inside Alpine 3.22 x86_64 with build-base, cmake, ninja, linux-headers, curl.
set -eu
destination=${1:?supply an absolute output path for llama-cli}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl --fail --location --silent --show-error https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b6500 -o "$work/source.tgz"
tar -xzf "$work/source.tgz" -C "$work" --strip-components=1
cmake -S "$work" -B "$work/out" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DLLAMA_CURL=OFF -DGGML_STATIC=ON \
  -DBUILD_SHARED_LIBS=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_SERVER=OFF -DCMAKE_EXE_LINKER_FLAGS=-static
cmake --build "$work/out" --target llama-cli -j "${JOBS:-4}"
strip "$work/out/bin/llama-cli"
cp "$work/out/bin/llama-cli" "$destination"
