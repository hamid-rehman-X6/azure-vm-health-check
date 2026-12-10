#!/bin/sh
# Azure Run Command passes parameters positionally. Use Bash for the deployment.
set -eu
commit="${1:?A full commit SHA is required}"
case "$commit" in
  *[!0-9a-f]*|'') echo 'Invalid commit SHA.' >&2; exit 1 ;;
esac
[ "${#commit}" -eq 40 ] || { echo 'Expected a 40-character commit SHA.' >&2; exit 1; }

script_file="$(mktemp /tmp/azure-health-deploy.XXXXXX.sh)"
trap 'rm -f -- "$script_file"' EXIT
curl --fail --silent --show-error --location \
  "https://raw.githubusercontent.com/hamid-rehman-X6/azure-vm-health-check/$commit/deploy/deploy-vm.sh" \
  --output "$script_file"
bash "$script_file" "$commit"
