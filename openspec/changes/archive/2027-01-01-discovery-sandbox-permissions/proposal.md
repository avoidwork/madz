# Proposal

## Why

The discovery tools (grep, glob, ls) do not check sandbox permissions at invocation time. A permission revoked mid-run still allows discovery operations.

## What Changes

- Add runtime permission check to discoveryImpl: refuse when filesystem:read is not in the enabled permissions set
- Pass permissions from config into the tool's options

## Non-goals

- Changing the registration-time gate
- Modifying other tools
