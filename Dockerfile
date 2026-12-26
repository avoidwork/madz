FROM node:26-slim AS builder

RUN apt-get update && \
    apt-get install -y python3 build-essential bash && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
COPY scripts/ ./scripts/

RUN npm ci

COPY src/ ./src/
COPY tests/ ./tests/

RUN npm prune --omit=dev

FROM node:26-slim

# System packages
RUN apt-get update && \
    apt-get install -y python3 ruby ruby-dev curl bash jq unzip wget ca-certificates git gh file zip xz-utils lz4 diffutils tree rsync openssh-server openssh-client cron ripgrep tzdata chromium golang maven gradle kotlin openjdk-21-jdk python3-pip rustc cargo build-essential bubblewrap libsqlite3-dev libyaml-dev zlib1g-dev pkg-config clang clang-format clang-tidy cppcheck scala lua5.4 luajit luarocks && \
    rm -rf /var/lib/apt/lists/* && \
    ssh-keygen -A && \
    useradd -m -d /home/madz -s /bin/bash -G node madz && \
    mkdir -p /run/sshd /root/.cache /home/madz/.cache /home/madz/.local/share/madz/logs && \
    printf '%s\n' '#!/bin/sh' '[ -f /etc/profile.d/madz-env.sh ] && . /etc/profile.d/madz-env.sh' 'if [ -x "/app" ]; then' '    cd /app && exec node --expose-gc index.js --mode interactive' 'fi' > /etc/profile.d/madz-app.sh && \
    passwd -d madz && \
    # Dev container: allow empty passwords for SSH access
    sed -i 's/^#*PermitEmptyPasswords.*/PermitEmptyPasswords yes/' /etc/ssh/sshd_config && \
    printf '%s\n' 'AcceptEnv *' >> /etc/ssh/sshd_config

# Lua static analysis — luacheck is a LuaRocks module, not a Debian package.
# Install it via luarocks so the build-time assertion below can verify it.
RUN luarocks install luacheck

# Ruby toolchain — Bundler and Rails at pinned versions for reproducible builds.
# ruby-dev provides the headers and mkmf library needed to compile native gem
# extensions (nokogiri, etc.); libsqlite3-dev, libyaml-dev, zlib1g-dev, and
# pkg-config supply the system libraries those extensions link against.
RUN gem install bundler:2.7.2 rails:8.1.4.1 --no-document

# Terraform & tflint — downloaded binaries (not in Debian repos)
ARG TARGETARCH
RUN TF_VER="1.16.3" && \
    TFLINT_VER="0.64.0" && \
    ARCH="${TARGETARCH:-$(uname -m)}" && \
    case "$ARCH" in \
      amd64|x86_64) ARCH="amd64" ;; \
      arm64|aarch64) ARCH="arm64" ;; \
      *) echo "Unsupported architecture: $ARCH" && exit 1 ;; \
    esac && \
    curl -fsSL "https://releases.hashicorp.com/terraform/${TF_VER}/terraform_${TF_VER}_linux_${ARCH}.zip" -o /tmp/terraform.zip && \
    unzip -o /tmp/terraform.zip -d /usr/local/bin && \
    rm /tmp/terraform.zip && \
    curl -fsSL "https://github.com/terraform-linters/tflint/releases/download/v${TFLINT_VER}/tflint_linux_${ARCH}.zip" -o /tmp/tflint.zip && \
    unzip -o /tmp/tflint.zip -d /usr/local/bin && \
    rm /tmp/tflint.zip && \
    chmod +x /usr/local/bin/terraform /usr/local/bin/tflint

# Environment
ENV HOME=/home/madz
# Pin the npm cache location so the chown target below is explicit and stable
# rather than implicitly derived from HOME.
ENV NPM_CONFIG_CACHE=/home/madz/.npm
# Use the apt-installed Chromium for puppeteer (PDF tool) instead of a download.
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
WORKDIR /app

# Permissions
RUN chown -R madz:node /app /home/madz && \
    chmod -R g+rwX /app /home/madz

# Explicitly create and own the relay's log directory so the madz user can
# write logs when the web relay runs as madz (not root).
RUN mkdir -p /home/madz/.local/share/madz/logs && \
    chown -R madz:node /home/madz/.local/share/madz/logs && \
    chmod -R g+rwX /home/madz/.local/share/madz/logs

# Symlink /large_tool_results to /tmp so large tool outputs stay off the writable layer
RUN ln -s /tmp /large_tool_results

# Install uv (no native Debian package)
RUN pip install --no-cache-dir uv --break-system-packages

# Node package managers (yarn, pnpm) — available as globals
RUN npm install -g yarn pnpm

# OpenSpec CLI — global module
RUN npm install -g @fission-ai/openspec@latest

# The global npm installs above run as root and populate the npm cache
# (/home/madz/.npm, pinned via NPM_CONFIG_CACHE) as root. Re-chown it so the
# madz user can read/write the cache without EACCES. This re-chown runs after
# every global install, so a future `npm install -g` cannot silently re-break
# ownership as long as it stays the last ownership operation on the cache.
RUN chown -R madz:node /home/madz/.npm
# The sandbox mounts a tmpfs at ~/.cache (see restrictedProcess), and cache-writing
# tools (git credential helpers, pip, cargo) run as the madz user. Ensure the
# directory exists and is owned by madz so those commands succeed without EACCES.
RUN chown -R madz:node /home/madz/.cache

# Build-time assertion: fail the build if the npm cache is not owned by madz,
# so the ownership regression cannot ship.
RUN test "$(stat -c '%U' /home/madz/.npm)" = madz

# Build-time assertion: fail the build if the Ruby toolchain is incomplete,
# so a broken toolchain is caught at build time rather than at first use.
RUN ruby --version && bundle --version && rails --version

# Build-time assertion: fail the build if the C/C++ toolchain is incomplete,
# so a broken toolchain is caught at build time rather than at first use.
RUN clang --version && clang-tidy --version && cppcheck --version

# Build-time assertion: fail the build if the Kotlin toolchain is incomplete,
# so a broken toolchain is caught at build time rather than at first use.
RUN kotlinc -version

# Build-time assertion: fail the build if the Scala toolchain is incomplete,
# so a broken toolchain is caught at build time rather than at first use.
RUN scala -version

# Build-time assertion: fail the build if the Lua toolchain is incomplete,
# so a broken toolchain is caught at build time rather than at first use.
RUN lua5.4 -v && luacheck --version

COPY --from=builder --chown=madz:node /app/node_modules ./node_modules
COPY --from=builder --chown=madz:node /app/package*.json ./
COPY --chown=madz:node LICENSE index.js config.yaml ./
COPY --chown=madz:node src/ ./src/
COPY --chown=madz:node prompts/ ./prompts/
COPY --chown=madz:node web/ ./web/
COPY --chown=madz:node .skills/ ./.skills/
# release-madz and audit-sys-prompt are part of the code repo, not the release image — remove them after copy
RUN rm -rf ./.skills/release-madz/ ./.skills/audit-sys-prompt/
RUN mkdir -p ./projects && chown madz:node ./projects
COPY --chown=madz:node docker-entrypoint.sh /docker-entrypoint.sh

RUN chmod +x /docker-entrypoint.sh
ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["sleep", "infinity"]
