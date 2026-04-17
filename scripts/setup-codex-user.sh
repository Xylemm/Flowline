#!/usr/bin/env bash

set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo $0" >&2
  exit 1
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
REPO_NAME="$(basename "${REPO_ROOT}" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-')"

TARGET_USER="${TARGET_USER:-codex}"
TARGET_GROUP="${TARGET_GROUP:-${TARGET_USER}}"
TARGET_HOME="${TARGET_HOME:-/home/${TARGET_USER}}"
SOURCE_USER="${SUDO_USER:-${SOURCE_USER:-franc}}"
SOURCE_HOME="$(getent passwd "${SOURCE_USER}" | cut -d: -f6)"
SHARED_GROUP="${SHARED_GROUP:-codex-${REPO_NAME}}"

if [[ -z "${SOURCE_HOME}" || ! -d "${SOURCE_HOME}" ]]; then
  echo "Could not resolve the source home for ${SOURCE_USER}." >&2
  exit 1
fi

if ! id -u "${TARGET_USER}" >/dev/null 2>&1; then
  useradd -m -s /bin/bash "${TARGET_USER}"
fi

if ! getent group "${SHARED_GROUP}" >/dev/null 2>&1; then
  groupadd "${SHARED_GROUP}"
fi

usermod -a -G "${SHARED_GROUP}" "${SOURCE_USER}"
usermod -a -G "${SHARED_GROUP}" "${TARGET_USER}"

chmod 700 "${TARGET_HOME}"

install -d -o "${TARGET_USER}" -g "${TARGET_GROUP}" \
  "${TARGET_HOME}/.cache" \
  "${TARGET_HOME}/.codex" \
  "${TARGET_HOME}/.config" \
  "${TARGET_HOME}/.local/bin" \
  "${TARGET_HOME}/.local/lib/node_modules/@openai" \
  "${TARGET_HOME}/.local/share"

# Copy the current Codex runtime into the dedicated user's home so the new
# account does not need to traverse the source user's personal directories.
rsync -a --delete \
  "${SOURCE_HOME}/.local/lib/node/" \
  "${TARGET_HOME}/.local/lib/node/"
rsync -a --delete \
  "${SOURCE_HOME}/.local/lib/node_modules/@openai/codex/" \
  "${TARGET_HOME}/.local/lib/node_modules/@openai/codex/"

ln -sfn ../lib/node/bin/node "${TARGET_HOME}/.local/bin/node"
ln -sfn ../lib/node/bin/npm "${TARGET_HOME}/.local/bin/npm"
ln -sfn ../lib/node/bin/npx "${TARGET_HOME}/.local/bin/npx"
ln -sfn ../lib/node_modules/@openai/codex/bin/codex.js "${TARGET_HOME}/.local/bin/codex"

cat > "${TARGET_HOME}/.npmrc" <<EOF
prefix=${TARGET_HOME}/.local
EOF
chown "${TARGET_USER}:${TARGET_GROUP}" "${TARGET_HOME}/.npmrc"
chmod 600 "${TARGET_HOME}/.npmrc"

if [[ "${REPO_ROOT}" == "${SOURCE_HOME}"* ]]; then
  parent_dir="$(dirname "${REPO_ROOT}")"
  while [[ "${parent_dir}" == "${SOURCE_HOME}"* ]]; do
    chgrp "${SHARED_GROUP}" "${parent_dir}"
    chmod 710 "${parent_dir}"
    [[ "${parent_dir}" == "${SOURCE_HOME}" ]] && break
    parent_dir="$(dirname "${parent_dir}")"
  done

  chgrp -R "${SHARED_GROUP}" "${REPO_ROOT}"
  chmod -R g+rwX "${REPO_ROOT}"
  find "${REPO_ROOT}" -type d -exec chmod g+s {} +
fi

# Copy the minimum Codex login/config state so the dedicated user can launch
# the CLI without redoing the full login flow.
for relative_path in .credentials.json auth.json config.toml; do
  source_path="${SOURCE_HOME}/.codex/${relative_path}"
  target_path="${TARGET_HOME}/.codex/${relative_path}"
  if [[ -f "${source_path}" ]]; then
    install -D -o "${TARGET_USER}" -g "${TARGET_GROUP}" -m 600 \
      "${source_path}" "${target_path}"
  fi
done

chown -R "${TARGET_USER}:${TARGET_GROUP}" \
  "${TARGET_HOME}/.cache" \
  "${TARGET_HOME}/.codex" \
  "${TARGET_HOME}/.config" \
  "${TARGET_HOME}/.local"

GIT_USER_NAME="$(git -C "${REPO_ROOT}" config user.name || true)"
GIT_USER_EMAIL="$(git -C "${REPO_ROOT}" config user.email || true)"

if [[ -n "${GIT_USER_NAME}" ]]; then
  runuser -u "${TARGET_USER}" -- git config --global user.name "${GIT_USER_NAME}"
fi

if [[ -n "${GIT_USER_EMAIL}" ]]; then
  runuser -u "${TARGET_USER}" -- git config --global user.email "${GIT_USER_EMAIL}"
fi

runuser -u "${TARGET_USER}" -- git config --global core.autocrlf false
runuser -u "${TARGET_USER}" -- git config --global core.eol lf
runuser -u "${TARGET_USER}" -- git config --global pull.rebase false
runuser -u "${TARGET_USER}" -- git config --global safe.directory /workspace

# Allow the invoking user to switch into the dedicated account without a
# password. This keeps the launcher smooth while still limiting the command to
# an unprivileged user.
sudoers_file="/etc/sudoers.d/${TARGET_USER}-launch"
printf '%s ALL=(%s) NOPASSWD: ALL\n' "${SOURCE_USER}" "${TARGET_USER}" > "${sudoers_file}"
chmod 440 "${sudoers_file}"
if command -v visudo >/dev/null 2>&1; then
  visudo -cf "${sudoers_file}" >/dev/null
fi

runuser -u "${TARGET_USER}" -- env HOME="${TARGET_HOME}" \
  PATH="${TARGET_HOME}/.local/bin:${TARGET_HOME}/.local/lib/node/bin:/usr/bin:/bin" \
  "${TARGET_HOME}/.local/bin/codex" --version

echo
echo "Dedicated WSL user '${TARGET_USER}' is ready."
echo "Launch the repo-only sandbox with: bash ${REPO_ROOT}/scripts/codex-yolo-wsl.sh"
