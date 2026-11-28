#!/usr/bin/env bash
# A stand is a test copy of one site with an extra stylesheet on top, kept outside the release.
# Files under stands/test-<n>/files are laid over the sources by the same paths.
#   pnpm stand up <n>      build stands/test-<n> on the server from the released sources and start it
#   pnpm stand down <n>    stop it and remove its image
#   pnpm stand status      which stands run
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SSH_KEY="$HOME/.ssh/sixnine_vps"
SSH_HOST="root@173.242.48.189"
REMOTE=/opt/sixnine/limans
STANDS=/opt/sixnine/stands
CADDY_DIR=/opt/sixnine/caddy
NETWORK=limans_default

ssh_do() { ssh -o BatchMode=yes -i "$SSH_KEY" "$SSH_HOST" "$@"; }
fail() {
  echo "FAILED: $*" >&2
  exit 1
}

MODE="${1:-}"

if [ "$MODE" = "status" ]; then
  ssh_do "docker ps -a --filter name=stand-test- --format '{{.Names}} {{.Status}} {{.Ports}}'"
  exit 0
fi

n="${2:-}"
[ "$n" != "3" ] || fail "test-3 занят, pnpm stand - только 1 и 2"
[[ "$n" =~ ^[1-2]$ ]] || fail "usage: pnpm stand up|down <1-2>, or pnpm stand status"
name="stand-test-$n"
port=$((3106 + n))

if [ "$MODE" = "down" ]; then
  ssh_do "docker rm -f $name >/dev/null 2>&1 || true; docker rmi $name >/dev/null 2>&1 || true"
  echo "stand test-$n is down"
  exit 0
fi

[ "$MODE" = "up" ] || fail "usage: pnpm stand up|down <1-2>, or pnpm stand status"

dir="$ROOT/stands/test-$n"
[ -f "$dir/site" ] && [ -f "$dir/look.css" ] || fail "stands/test-$n needs the files site and look.css"
[ -f "$ROOT/stands/stand.css" ] || fail "stands/stand.css is missing"
base=$(tr -d '[:space:]' <"$dir/site")
work="$STANDS/test-$n/src"

# The stand reads the production API. Only the Caddy rule keeps its orders and leads out of the production database.
ssh_do "grep -q '(stand)' $CADDY_DIR/0-stand.caddy && grep -q 'import stand_host test-$n $port' $CADDY_DIR/stands.caddy" ||
  fail "Caddy on the server has no no-write rule for test-$n, nothing started"
ssh_do "test -f $REMOTE/src/sites/$base/app/assets/css/overrides.css" || fail "the released sources have no sites/$base with overrides.css"

echo "== sources of release $(ssh_do "sed -n 's/^RELEASE=//p' $REMOTE/.env"), site $base"
ssh_do "rm -rf $work && mkdir -p $work && cp -a $REMOTE/src/. $work/"
cat "$dir/look.css" "$ROOT/stands/stand.css" | ssh_do "cat >>$work/sites/$base/app/assets/css/overrides.css"
if [ -d "$dir/files" ]; then
  tar -C "$dir/files" -cf - . | ssh_do "tar -C $work -xf -"
fi

echo "== image"
old=$(ssh_do "docker images -q $name")
ssh_do "cd $work && docker build -q -f docker/storefront.Dockerfile --build-arg SITE=$base -t $name ." >/dev/null

echo "== up"
ssh_do "docker rm -f $name >/dev/null 2>&1 || true"
ssh_do "docker run -d --name $name --restart unless-stopped --network $NETWORK -p 127.0.0.1:$port:3000 -e NUXT_API_BASE=http://api:3001 -e NUXT_GATEWAY_ENV=test -e NUXT_DEBUG_KEY=sixnine $name >/dev/null"
ok=""
for _ in $(seq 1 30); do
  if ssh_do "curl -sf --max-time 10 -o /dev/null http://127.0.0.1:$port/_nuxt/builds/latest.json && curl -sf --max-time 20 -o /dev/null http://127.0.0.1:$port/"; then
    ok=1
    break
  fi
  sleep 2
done
[ -n "$ok" ] || {
  ssh_do "docker logs --tail 30 $name" || true
  fail "stand test-$n does not answer on port $port"
}

new=$(ssh_do "docker images -q $name")
[ -z "$old" ] || [ "$old" = "$new" ] || ssh_do "docker rmi $old >/dev/null 2>&1 || true"
ssh_do "rm -rf $work"
ssh_do "docker builder prune -f --max-used-space 5GB >/dev/null" || true

echo "stand test-$n is up on its address from docker/caddy/stands.caddy"
