#!/usr/bin/env bash

# 1. Install the latest stable Python via uv
uv python install

# 2. Initialize a new project in your current directory
uv init

# 3. Create the .venv using that latest Python
uv venv

# 4. Install the module into the .venv
uv add pyseccomp

