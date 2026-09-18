#!/bin/bash
# One-time setup of an Amazon Linux 2023 host for PrepMate: Docker with the
# compose and buildx plugins, git, and swap.
#
# Paste this whole file into "User data" when launching the instance (it runs
# once, as root, on first boot; output goes to /var/log/cloud-init-output.log),
# or run it by hand:
#
#   sudo bash deploy/ec2/bootstrap.sh
#
# Safe to run again.
set -euo pipefail

ARCH=$(uname -m)
case "$ARCH" in
  x86_64) BUILDX_ARCH=amd64 ;;   # t3.*
  aarch64) BUILDX_ARCH=arm64 ;;  # t4g.*
  *) echo "Unsupported architecture: $ARCH" >&2; exit 1 ;;
esac

echo "== Docker and git"
dnf install -y docker git
systemctl enable --now docker
# Lets ec2-user run docker without sudo (takes effect at its next login).
usermod -aG docker ec2-user

echo "== Docker Compose and buildx plugins (not packaged for Amazon Linux 2023)"
PLUGINS=/usr/local/lib/docker/cli-plugins
mkdir -p "$PLUGINS"
curl -fsSL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$ARCH" \
  -o "$PLUGINS/docker-compose"
BUILDX_VERSION=$(curl -fsSL https://api.github.com/repos/docker/buildx/releases/latest |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["tag_name"])')
curl -fsSL "https://github.com/docker/buildx/releases/download/$BUILDX_VERSION/buildx-$BUILDX_VERSION.linux-$BUILDX_ARCH" \
  -o "$PLUGINS/docker-buildx"
chmod +x "$PLUGINS/docker-compose" "$PLUGINS/docker-buildx"

echo "== 2 GB swap"
# A t3.small has 2 GB of RAM. Building the images (and a busy moment with
# Chromium printing a PDF) can need more; swap turns an out-of-memory kill into
# a slowdown.
if ! swapon --show=NAME --noheadings | grep -qx /swapfile; then
  [[ -f /swapfile ]] || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab

echo "== User namespaces (Chromium's sandbox for PDF downloads needs them)"
if [[ "$(sysctl -n user.max_user_namespaces)" == "0" ]]; then
  echo 'user.max_user_namespaces = 15000' > /etc/sysctl.d/90-prepmate-userns.conf
  sysctl --system >/dev/null
fi
echo "user.max_user_namespaces = $(sysctl -n user.max_user_namespaces)"

echo "== Done"
docker --version
docker compose version
docker buildx version
free -h
