#!/bin/bash
# Write every .env file the stack reads, from SSM Parameter Store.
#
#   bash deploy/ec2/fetch-env.sh        (deploy.sh runs it for you)
#
# Parameters are SecureStrings named /prepmate/prod/<group>/<NAME>. Each file
# gets the groups listed below; docs/deploy-ec2.md lists every parameter.
#
#   backend/.env (compose's ${...} values)   compose
#   gateway                                   gateway
#   auth, billing                             common + own name
#   resume, interview, roadmap                common + ai + own name
#
# The instance role must allow ssm:GetParametersByPath on /prepmate/prod/*.
# Values must be single-line and must not contain a single quote; store the
# Firebase service account base64-encoded.
set -euo pipefail

PREFIX=${SSM_PREFIX:-/prepmate/prod}
REPO=$(cd "$(dirname "$0")/../.." && pwd)
BACKEND="$REPO/backend"

# Don't rely on the CLI finding the region by itself: ask the instance
# metadata service (IMDSv2) which region this instance runs in.
if [[ -z "${AWS_REGION:-}" ]]; then
  TOKEN=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token \
    -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')
  AWS_REGION=$(curl -fsS -H "X-aws-ec2-metadata-token: $TOKEN" \
    http://169.254.169.254/latest/meta-data/placement/region)
  export AWS_REGION
fi

# Print NAME='value' lines for one group. Single quotes make docker compose
# take the value literally: no ${...} interpolation of a password with a $.
group() {
  aws ssm get-parameters-by-path --path "$PREFIX/$1" --with-decryption --output json |
    python3 -c '
import json, re, sys

QUOTE = chr(39)

for param in json.load(sys.stdin)["Parameters"]:
    full, value = param["Name"], param["Value"]
    name = full.rsplit("/", 1)[1]
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", name):
        sys.exit(full + ": the last part of the name must be an environment variable name")
    if "\n" in value or "\r" in value or QUOTE in value:
        sys.exit(full + ": the value must be one line without single quotes (base64-encode it)")
    print(name + "=" + QUOTE + value + QUOTE)
'
}

# write_env FILE [GROUP...] -- atomically, readable by the owner only. Any
# group that fails stops the script (set -e) before the file is touched.
write_env() {
  local file=$1 content out name tmp
  shift

  content="# Written by deploy/ec2/fetch-env.sh from SSM $PREFIX. Edit the parameters, not this file."$'\n'
  for name in "$@"; do
    out=$(group "$name")
    if [[ -n "$out" ]]; then content+="$out"$'\n'; fi
  done

  tmp=$(mktemp "$file.XXXXXX")
  printf '%s' "$content" > "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$file"

  # Names only, never values.
  echo "${file#"$REPO"/}: $(awk -F= '!/^#/ { printf "%s ", $1 }' "$file")"
}

umask 077

write_env "$BACKEND/.env" compose
# Computed rather than stored: where this checkout keeps the resume service's
# seccomp profile (see docker-compose.prod.yml).
echo "CHROMIUM_SECCOMP_PROFILE='$REPO/deploy/ec2/chromium-seccomp.json'" >> "$BACKEND/.env"

write_env "$BACKEND/gateway/.env" gateway
write_env "$BACKEND/services/auth/.env" common auth
write_env "$BACKEND/services/billing/.env" common billing
write_env "$BACKEND/services/resume/.env" common ai resume
write_env "$BACKEND/services/interview/.env" common ai interview
write_env "$BACKEND/services/roadmap/.env" common ai roadmap
