#!/bin/sh
# Persist container environment variables into a sourceable file
# so they are available in all SSH login sessions.
#
# Environment variables set by Docker (e.g. via docker-compose.yml
# or --env) exist in /proc/self/environ when this script runs.
# We write them to /etc/madz-env.sh as export statements, then
# ensure /etc/profile.d/madz-env.sh sources that file.

# Write env vars with export prefix so /etc/madz-env.sh is sourceable.
# Filter out shell-internal variables that don't need exporting.
env | sed 's/^\([^=]*\)=\(.*\)/export \1="\2"/' | grep -v '^export PWD=' | grep -v '^export SHLVL=' | grep -v '^export _=' > /etc/madz-env.sh

# Create profile.d script that sources the env file
printf '%s\n' '#!/bin/sh' '[ -f /etc/madz-env.sh ] && . /etc/madz-env.sh' > /etc/profile.d/madz-env.sh
chmod a+r /etc/profile.d/madz-env.sh

# Ensure checkpoints and vector search directories are writable (handles host-mounted volumes)
mkdir -p /app/memory/checkpoints /app/memory/vectorSearch
chown -R madz:node /app/memory/checkpoints /app/memory/vectorSearch
chmod -R u+rwX /app/memory/checkpoints /app/memory/vectorSearch

# Start sshd as a background process so it picks up injected env vars
/usr/sbin/sshd -D &

# Start the cron daemon so scheduled jobs execute
cron -f &

# Start the web SSH terminal relay when the user opts in via WEB_RELAY_ENABLED=true.
# The relay is a standalone service (src/web/relay.js), completely disconnected
# from the core agent engine. It is gated by config.yaml (webRelay.enabled) and
# the logical env var WEB_RELAY_ENABLED maps to it via the config loader's
# schema-driven reverse map.
if [ "$WEB_RELAY_ENABLED" = "true" ]; then
  cd /app && exec su -s /bin/sh madz -c 'node src/web/relay.js'
fi

# Run the CMD (e.g. sleep infinity)
exec "$@"
