#!/bin/bash
# Pull the latest code and (re)start PrepMate on this host.
#
#   bash deploy/ec2/deploy.sh
#
# Run as ec2-user (in a Session Manager shell: sudo su - ec2-user).
set -euo pipefail

# Everything is inside main(), which bash reads whole before running it, so the
# `git pull` below can safely rewrite this file mid-run.
main() {
  local repo
  repo=$(cd "$(dirname "$0")/../.." && pwd)
  cd "$repo"

  echo "== Pulling the latest code"
  git pull --ff-only

  echo "== Writing .env files from SSM Parameter Store"
  bash deploy/ec2/fetch-env.sh

  cd backend

  # Fails fast, before any build, when a ${...} value is missing.
  compose config --quiet

  # One image at a time: seven parallel builds would thrash 2 GB of RAM.
  local service
  for service in auth billing interview roadmap resume gateway web; do
    echo "== Building $service"
    compose build "$service"
  done

  echo "== Starting"
  compose up -d --remove-orphans

  # The previous images are no longer used; free the disk.
  docker image prune -f

  compose ps
}

compose() {
  docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"
}

main "$@"
