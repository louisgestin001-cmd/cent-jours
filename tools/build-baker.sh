#!/bin/sh
# Compile le traceur C++ (multithread).
set -e
cd "$(dirname "$0")/.."
mkdir -p build public/baked
${CXX:-g++} -std=c++20 -O3 -march=native -ffast-math -fno-finite-math-only -pthread -Wall -Wextra src/cpp-gi-baker/main_cli.cpp -o build/limon-bake
