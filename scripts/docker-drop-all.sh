#!/usr/bin/env bash
set -euo pipefail
# Compatibility alias. Never stop unrelated projects or remove data volumes.
cd "$(dirname "$0")/.."
exec node scripts/local-compose.mjs down
