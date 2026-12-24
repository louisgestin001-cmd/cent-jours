#!/bin/sh
# Synthétise les matières et les compresse : public/tex/albedo.jpg et relief.jpg (bandes verticales de 16 couches 512²).
set -e
cd "$(dirname "$0")/.."; mkdir -p build public/tex
${CXX:-g++} -std=c++20 -O3 -march=native -ffast-math -pthread src/cpp-matieres/matieres.cpp -o build/matieres
build/matieres build
python3 -c "
from PIL import Image
Image.open('build/albedo.ppm').save('public/tex/albedo.jpg',quality=86,subsampling=0)
Image.open('build/relief.ppm').save('public/tex/relief.jpg',quality=90,subsampling=0)"
ls -l public/tex
