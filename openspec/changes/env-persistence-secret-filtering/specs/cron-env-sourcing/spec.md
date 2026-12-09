# cron-env-sourcing — Delta Spec

## ADDED Requirements

### Requirement: Persisted env files exclude secret-looking variables
The system SHALL NOT write environment variables whose names match the secret suffix pattern `/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|PASSWD)$/i` (case-insensitive) to `.env.cron` or `/etc/madz-env.sh`. All other variables with valid shell-identifier names SHALL continue to be persisted.

#### Scenario: Secret-suffix variables are excluded from .env.cron
- **WHEN** `FOO_TOKEN`, `BAR_API_KEY`, and `BAZ_PASSWORD` are present in `process.env` and `.env.cron` is written
- **THEN** none of those variable names appear in the file

#### Scenario: Secret-suffix variables are excluded from /etc/madz-env.sh
- **WHEN** the docker entrypoint writes `/etc/madz-env.sh` with secret-suffix variables in the environment
- **THEN** those variables are not written to the file

#### Scenario: Non-secret variables are still persisted
- **WHEN** `.env.cron` is written with variables such as `OPENAI_BASE_URL`, `NODE_OPTIONS`, and `TZ` in the environment
- **THEN** those variables appear in the file as `export KEY='VALUE'` lines

### Requirement: Persisted env files are owner-only
The system SHALL create `.env.cron` and `/etc/madz-env.sh` with mode `0600` (owner read/write only), regardless of the process umask. The profile.d shim at `/etc/profile.d/madz-env.sh` SHALL remain readable by all users and SHALL contain no variable values — it only sources the env file.

#### Scenario: .env.cron has mode 0600
- **WHEN** `.env.cron` is written
- **THEN** `statSync(envPath).mode & 0o777` equals `0o600`

#### Scenario: /etc/madz-env.sh has mode 0600
- **WHEN** the docker entrypoint writes `/etc/madz-env.sh`
- **THEN** the file mode is `0600`

#### Scenario: profile.d shim stays readable and value-free
- **WHEN** the docker entrypoint finishes
- **THEN** `/etc/profile.d/madz-env.sh` is world-readable and contains only a source statement, no variable values

## MODIFIED Requirements

### Requirement: Madz writes .env.cron on startup
The system SHALL write a `.env.cron` file to the project working directory on application startup, containing the required environment variables in `export KEY='VALUE'` format with single-quote escaping, excluding variables whose names match the secret suffix pattern. The file SHALL be created with mode `0600`. The file SHALL be written before any crontab synchronization occurs.

#### Scenario: Env file is written at startup
- **WHEN** the application starts with schedules enabled
- **THEN** a `.env.cron` file exists at `{cwd}/.env.cron` containing exported environment variables

#### Scenario: Env file contains required variables
- **WHEN** the `.env.cron` file is written
- **THEN** it includes `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `NODE_OPTIONS`, and `TZ` if present in `process.env`

#### Scenario: Env file excludes secret-suffix variables
- **WHEN** the `.env.cron` file is written with `FOO_TOKEN` and `BAR_API_KEY` in `process.env`
- **THEN** those variables are excluded while non-secret variables are kept

#### Scenario: Env file is written before crontab sync
- **WHEN** the application starts and `Cron.sync()` is called
- **THEN** `.env.cron` exists before any crontab entries are written

#### Scenario: Env file is owner-only
- **WHEN** `.env.cron` is written
- **THEN** its mode is `0600` regardless of umask