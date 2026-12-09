#!/bin/sh
# Persist container environment variables into a sourceable file
# so they are available in all SSH login sessions.
#
# Environment variables set by Docker (e.g. via docker-compose.yml
# or --env) exist in /proc/self/environ when this script runs.
# We write them to /etc/madz-env.sh as export statements, then
# ensure /etc/profile.d/madz-env.sh sources that file.
#
# Security: variables whose names look like secrets are never
# persisted, the env file is owner-only (0600), and values are
# single-quote escaped so they cannot expand or execute when a
# login shell sources the file.

ENV_FILE=/etc/madz-env.sh

# Write env vars with export prefix so /etc/madz-env.sh is sourceable.
# Skip shell-internal variables and secret-looking names (suffix match,
# case-insensitive — mirrors SECRET_ENV_SUFFIX in src/scheduler/cron.js).
# Values are wrapped in single quotes with ' escaped as '\'' so $, ",
# and backticks round-trip literally instead of expanding on source.
(
	umask 077
	: > "$ENV_FILE"
	env | while IFS='=' read -r key value; do
		case "$key" in
		PWD | SHLVL | _) continue ;;
		esac
		lower=$(printf '%s' "$key" | tr 'A-Z' 'a-z')
		case "$lower" in
		*key | *token | *secret | *password | *credential | *passwd) continue ;;
		esac
		escaped=$(printf '%s' "$value" | sed "s/'/'\\\\''/g")
		printf "export %s='%s'\n" "$key" "$escaped" >>"$ENV_FILE"
	done
)
chmod 600 "$ENV_FILE"

# Create profile.d script that sources the env file. The shim holds no
# values — it only points at the owner-only env file — so it stays readable.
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

# Run the CMD (e.g. sleep infinity)
exec "$@"