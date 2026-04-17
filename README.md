# Flowline

Flowline is initialized as a WSL-friendly repository.

## Working From WSL

For the smoothest development experience:

1. Open the project from WSL, not Windows PowerShell.
2. Prefer storing the active working copy in the Linux filesystem, such as `~/projects/Flowline`, instead of `/mnt/c/...`.
3. Keep line endings normalized to LF.

## Quick Start

```bash
git clone https://github.com/Xylemm/Flowline.git ~/projects/Flowline
cd ~/projects/Flowline
```

This repository currently contains only the initial project scaffolding, so the next step is to add the actual application code and runtime setup.

## Dedicated WSL Codex User

For a safer "yolo" workflow inside WSL, this repository includes a dedicated-user launcher that runs Codex inside a `bubblewrap` filesystem sandbox.

Setup once:

```bash
cd /mnt/c/Users/franc/OneDrive/Documents/GitHub/Flowline/Flowline
sudo bash ./scripts/setup-codex-user.sh
```

That setup step also copies the current Codex login/config into the dedicated
user and installs a narrow `sudo` rule so `bash ./scripts/codex-yolo-wsl.sh`
can switch to the `codex` account without prompting every time.

If you keep a Linux-side clone like `~/Flowline`, run the setup script from
that clone too. The setup script grants the dedicated `codex` user access to
that specific working tree.

Launch Codex in repo-only mode:

```bash
bash ./scripts/codex-yolo-wsl.sh
```

Inside that launcher:

1. Codex runs as the dedicated `codex` Linux user.
2. The sandbox exposes the repository as `/workspace`.
3. Paths like `/mnt/c` and `/home/franc` are not mounted inside the Codex process.

This reduces filesystem blast radius substantially, but it is still a local sandbox. Review any commands that require network access, credentials, or host-level privileges.
