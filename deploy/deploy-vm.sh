#!/usr/bin/env bash
# Deploy an already configured Ubuntu VM. Run as root through Azure Run Command.
set -euo pipefail
export PATH="/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

commit="${1:-}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || { echo 'A full commit SHA is required.' >&2; exit 1; }
[[ "$EUID" -eq 0 ]] || { echo 'Run this script through Azure Run Command as root.' >&2; exit 1; }

exec 9>/var/lock/azure-health-deploy.lock
flock -n 9 || { echo 'Another deployment is already running.' >&2; exit 1; }

backend_dir=/opt/azure-health/backend
frontend_dir=/var/www/azure-health
build_user=azureuser
for executable in curl tar runuser node npm systemctl flock; do
  command -v "$executable" >/dev/null || { echo "Missing prerequisite: $executable" >&2; exit 1; }
done
id "$build_user" >/dev/null
[[ -d "$backend_dir/dist" && -f "$backend_dir/package.json" && -f "$frontend_dir/index.html" ]] || {
  echo 'Initial manual deployment must be completed before enabling CD.' >&2
  exit 1
}

work_dir="$(mktemp -d /tmp/azure-health-cd.XXXXXX)"
changed=0
finish() {
  result=$?
  trap - EXIT
  if [[ "$result" -ne 0 && "$changed" -eq 1 ]]; then
    echo 'Deployment failed; attempting to restore the previous build.' >&2
    set +e
    cp -a "$work_dir/backup/backend-dist/." "$backend_dir/dist/"
    cp -a "$work_dir/backup/backend-package.json" "$backend_dir/package.json"
    cp -a "$work_dir/backup/frontend/." "$frontend_dir/"
    systemctl restart azure-health
    echo 'Previous build restore attempted; check the service and health endpoint.' >&2
  fi
  rm -rf -- "$work_dir"
  exit "$result"
}
trap finish EXIT

chmod 711 "$work_dir"
mkdir "$work_dir/source"
curl --fail --silent --show-error --location \
  "https://codeload.github.com/hamid-rehman-X6/azure-vm-health-check/tar.gz/$commit" \
  --output "$work_dir/source.tar.gz"
tar -xzf "$work_dir/source.tar.gz" --strip-components=1 -C "$work_dir/source"
chown -R "$build_user:$(id -gn "$build_user")" "$work_dir/source"

# Dependency installation and build run as the normal VM user, not root.
runuser -u "$build_user" -- bash -c \
  'set -euo pipefail; cd "$1"; npm ci --no-fund; npm run build' \
  _ "$work_dir/source"

[[ -f "$work_dir/source/backend/dist/server.js" && -f "$work_dir/source/frontend/dist/index.html" ]]
mkdir -m 700 "$work_dir/backup"
cp -a "$backend_dir/dist" "$work_dir/backup/backend-dist"
cp -a "$backend_dir/package.json" "$work_dir/backup/backend-package.json"
cp -a "$frontend_dir" "$work_dir/backup/frontend"

changed=1
cp -r "$work_dir/source/backend/dist/." "$backend_dir/dist/"
cp "$work_dir/source/backend/package.json" "$backend_dir/package.json"
cp -r "$work_dir/source/frontend/dist/." "$frontend_dir/"
chmod -R a+rX "$backend_dir/dist" "$frontend_dir"
chmod a+r "$backend_dir/package.json"
systemctl restart azure-health

for attempt in {1..10}; do
  if node --input-type=module -e '
    for (const url of ["http://127.0.0.1:3000/api/health", "http://127.0.0.1/api/health"]) {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
      if (!response.ok || (await response.json()).status !== "healthy") process.exit(1);
    }
  '; then
    printf 'AZURE_HEALTH_DEPLOYED:%s\n' "$commit"
    exit 0
  fi
  sleep 2
done

echo 'The deployed API did not pass its health checks.' >&2
exit 1
