#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
TARGET_USER="${CODEX_WSL_USER:-codex}"
TARGET_HOME="$(getent passwd "${TARGET_USER}" | cut -d: -f6 || true)"
REPO_NAME="$(basename "${REPO_ROOT}")"
TARGET_UID="$(id -u "${TARGET_USER}" 2>/dev/null || true)"

if [[ -z "${TARGET_HOME}" || -z "${TARGET_UID}" ]]; then
  echo "The '${TARGET_USER}' user is missing. Run sudo ./scripts/setup-codex-user.sh first." >&2
  exit 1
fi

if ! sudo -n -u "${TARGET_USER}" test -x "${TARGET_HOME}/.local/bin/codex"; then
  echo "Codex is not ready for '${TARGET_USER}'. Re-run sudo bash ./scripts/setup-codex-user.sh and make sure it completes successfully." >&2
  exit 1
fi

add_ro_bind_if_exists() {
  local path="$1"
  if [[ -e "${path}" ]]; then
    BWRAP_ARGS+=(--ro-bind "${path}" "${path}")
  fi
}

TERM_VALUE="${TERM:-xterm-256color}"
COLORTERM_VALUE="${COLORTERM:-}"
NO_COLOR_VALUE="${NO_COLOR:-}"

BWRAP_ARGS=(
  --unshare-all
  --share-net
  --die-with-parent
  --hostname "codex-${REPO_NAME,,}"
  --clearenv
  --setenv HOME "${TARGET_HOME}"
  --setenv USER "${TARGET_USER}"
  --setenv LOGNAME "${TARGET_USER}"
  --setenv SHELL /bin/bash
  --setenv TERM "${TERM_VALUE}"
  --setenv COLORTERM "${COLORTERM_VALUE}"
  --setenv NO_COLOR "${NO_COLOR_VALUE}"
  --setenv PATH "${TARGET_HOME}/.local/bin:${TARGET_HOME}/.local/lib/node/bin:/usr/local/bin:/usr/bin:/bin"
  --setenv PWD /workspace
  --setenv XDG_CACHE_HOME "${TARGET_HOME}/.cache"
  --setenv XDG_CONFIG_HOME "${TARGET_HOME}/.config"
  --setenv XDG_DATA_HOME "${TARGET_HOME}/.local/share"
  --setenv XDG_RUNTIME_DIR "/run/user/${TARGET_UID}"
  --setenv CODEX_HOME "${TARGET_HOME}/.codex"
  --setenv NPM_CONFIG_PREFIX "${TARGET_HOME}/.local"
  --proc /proc
  --dev /dev
  --tmpfs /tmp
  --dir /mnt
  --dir /mnt/wsl
  --dir /run
  --dir /run/user
  --dir "/run/user/${TARGET_UID}"
  --bind "${TARGET_HOME}" "${TARGET_HOME}"
  --bind "${REPO_ROOT}" /workspace
  --chdir /workspace
)

add_ro_bind_if_exists /bin
add_ro_bind_if_exists /etc
add_ro_bind_if_exists /lib
add_ro_bind_if_exists /lib64
add_ro_bind_if_exists /opt
add_ro_bind_if_exists /sbin
add_ro_bind_if_exists /usr
add_ro_bind_if_exists /usr/local
add_ro_bind_if_exists /mnt/wsl/resolv.conf

exec sudo -n -u "${TARGET_USER}" \
  bwrap "${BWRAP_ARGS[@]}" \
  "${TARGET_HOME}/.local/bin/codex" \
  --dangerously-bypass-approvals-and-sandbox \
  -C /workspace \
  "$@"
