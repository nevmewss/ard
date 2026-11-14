#!/usr/bin/env bash
# Releases the API, the admin and every site in sites/ to the VPS together, rule 10 of README.
#   pnpm release [--allow-dirty]    site builds here, images on the server, up, checks, Caddy, git tag
#   pnpm release --rollback         back to the previous release
#   pnpm release --status           what runs on the server now
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SSH_KEY="$HOME/.ssh/sixnine_vps"
SSH_HOST="root@173.242.48.189"
REMOTE=/opt/sixnine/limans
CADDY_DIR=/opt/sixnine/caddy
GATEWAY_PUBLIC=https://api.storeforge.link/gateway/health
BUILD_LOG=/tmp/limans-release-build.log
PACKER=docker/storefront.prebuilt.Dockerfile

ssh_do() { ssh -o BatchMode=yes -i "$SSH_KEY" "$SSH_HOST" "$@"; }
# A release on the server is two files side by side, the image tags and the compose file they were released with:
# .env and compose.prod.yml of the running release (compose reads .env by itself), .env.previous and
# compose.previous.yml of the one before, .env.next and compose.next.yml of the one being released.
pair() {
  case $1 in
    current) ENV_FILE=.env COMPOSE_FILE=compose.prod.yml ;;
    previous) ENV_FILE=.env.previous COMPOSE_FILE=compose.previous.yml ;;
    next) ENV_FILE=.env.next COMPOSE_FILE=compose.next.yml ;;
  esac
}
compose() {
  pair "$1"
  shift
  ssh_do "cd $REMOTE && docker compose --env-file $ENV_FILE -f $COMPOSE_FILE $*"
}
recorded() { ssh_do "sed -n 's/^$2=//p' $REMOTE/$1"; }
fail() {
  echo "FAILED: $*" >&2
  exit 1
}
migrations_in_db() {
  compose current exec -T db sh -c "'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -tAc \"select count(*) from drizzle.__drizzle_migrations\"'"
}
migrations_in_image() {
  ssh_do "docker run --rm limans-api:$1 node -e \"console.log(require('./drizzle/meta/_journal.json').entries.length)\""
}
newest_dump() { ssh_do "ls -1t $REMOTE/backups/limans-*.sql.gz 2>/dev/null | head -1"; }
record_release() {
  ssh_do "cd $REMOTE && { cmp -s .env .env.next || [ ! -f .env ] || { mv .env .env.previous && mv compose.prod.yml compose.previous.yml; }; } && mv .env.next .env && mv compose.next.yml compose.prod.yml && rm -rf src && mv src.next src"
}
gateway_ok() { curl -sf --max-time 10 "$GATEWAY_PUBLIC" >/dev/null; }
gateway_version() { curl -sf --max-time 10 "$GATEWAY_PUBLIC" | sed -n 's/.*"version" *: *\([0-9][0-9]*\).*/\1/p'; }
site_ok() {
  local port ports deadline=$((SECONDS + 20))
  # The ports come from the compose file of the release that was started: the previous one may have fewer sites.
  pair "$1"
  ports=$(ssh_do "grep -o '127\.0\.0\.1:[0-9]*:3000' $REMOTE/$COMPOSE_FILE | cut -d: -f2") || return 1
  [ -n "$ports" ] || return 1
  for port in $ports; do
    # A site has no healthcheck, so "up --wait" can return while its server is still starting.
    until ssh_do "curl -sf --max-time 10 -o /dev/null http://127.0.0.1:$port/_nuxt/builds/latest.json && curl -sf --max-time 20 -o /dev/null http://127.0.0.1:$port/"; do
      [ "$SECONDS" -lt "$deadline" ] || return 1
      sleep 1
    done
  done
  # The admin shell is static, so this also proves the Nitro proxy reaches the API: 401 without a session, not 502.
  [ "$(ssh_do "curl -s --max-time 10 -o /dev/null -w '%{http_code}' http://127.0.0.1:3102/api/admin/me")" = 401 ]
}
# The tag of an image is a hash of the files its Dockerfile copies in. An image whose files did not change keeps
# its tag, so it is not built again and compose leaves its container running.
image_tag() {
  local dockerfile=$1 site=$2 path hashes unread
  unread=$(grep -iE '^[[:space:]]*(ADD|COPY)[[:space:]]|--mount=type=bind' "$dockerfile" | grep -v -e '^COPY --from=' -e '^COPY [^-][^\\]*$' || true)
  if [ -n "$unread" ]; then
    echo "$dockerfile: this script cannot read '$unread', its files would be left out of the tag" >&2
    return 1
  fi
  hashes="$site $(git rev-parse "$TREE:$dockerfile" "$TREE:.dockerignore")" || return 1
  for path in $(sed -n 's/^COPY \([^-].*\) [^ ]*$/\1/p' "$dockerfile" | sed "s|\$SITE|$site|g"); do
    hashes="$hashes $(git rev-parse "$TREE:$path")" || return 1
  done
  echo "$hashes" | git hash-object --stdin | cut -c1-12
}
# A site is built here and its image only packs the result: seven site builds take about three minutes on the
# server and half a minute here. The tag still comes from the sources, read off the Dockerfile that builds a stand.
plan_image() {
  local var=$1 repo=$2 dockerfile=$3 site=${4:-} packer=${5:-} tag
  tag=$(image_tag "$dockerfile" "$site") || fail "could not hash the files of $repo"
  if [ -n "$packer" ]; then
    tag=$(echo "$tag $(git rev-parse "$TREE:$packer")" | git hash-object --stdin | cut -c1-12) || fail "could not hash $packer"
  fi
  VERSIONS+=$'\n'"$var=$tag"
  BUILDS+=("$repo:$tag ${packer:-$dockerfile} $site")
}
build_images() {
  local build image dockerfile site missing filters=() outputs=()
  missing=$(printf '%s\n' "${BUILDS[@]}" | cut -d' ' -f1 |
    ssh_do 'while read -r image; do docker image inspect "$image" >/dev/null 2>&1 || echo "$image"; done') || return 1
  for build in "${BUILDS[@]}"; do
    read -r image dockerfile site <<<"$build"
    if [ "$dockerfile" = "$PACKER" ] && grep -qxF "$image" <<<"$missing"; then
      filters+=(--filter "@limans/site-$site")
      outputs+=("sites/$site/.output")
    fi
  done
  if [ ${#outputs[@]} -gt 0 ]; then
    rm -rf "${outputs[@]}"
    pnpm install --frozen-lockfile --prefer-offline || return 1
    pnpm "${filters[@]}" build || return 1
  fi
  # The sources wait in src.next, src stays the code of the running release until this one is recorded.
  {
    git ls-files -z -co --exclude-standard
    [ ${#outputs[@]} -eq 0 ] || printf '%s\0' "${outputs[@]}"
  } | tar --null -czf - -T - |
    ssh_do "rm -rf $REMOTE/src.next && mkdir -p $REMOTE/src.next && tar -xzf - -C $REMOTE/src.next" || return 1
  for build in "${BUILDS[@]}"; do
    read -r image dockerfile site <<<"$build"
    grep -qxF "$image" <<<"$missing" || continue
    ssh_do "cd $REMOTE/src.next && docker build -q -f $dockerfile ${site:+--build-arg SITE=$site} -t $image ." </dev/null || return 1
  done
}

cd "$ROOT"
SITES=$(ls sites)
MODE="${1:-}"
# A mistyped argument used to fall through to a full release.
case "$MODE" in
  "" | --allow-dirty | --rollback | --status) ;;
  *) fail "unknown argument $MODE" ;;
esac
[ $# -le 1 ] || fail "one argument at most, got $#"

if [ "$MODE" = "--status" ]; then
  ssh_do "cd $REMOTE && echo current && cat .env && echo previous && (cat .env.previous 2>/dev/null || echo none) && docker compose -f compose.prod.yml ps -a --format '{{.Service}} {{.Image}} {{.Status}}'"
  exit 0
fi

if [ "$MODE" = "--rollback" ]; then
  ssh_do "test -f $REMOTE/.env.previous" || fail "no previous release on the server"
  current=$(recorded .env RELEASE)
  previous=$(recorded .env.previous RELEASE)
  in_db=$(migrations_in_db || true)
  known=$(migrations_in_image "$(recorded .env.previous V_API)" || true)
  [[ "$in_db" =~ ^[0-9]+$ && "$known" =~ ^[0-9]+$ ]] || fail "could not count the migrations (database '$in_db', $previous '$known'), nothing touched"
  if [ "$in_db" -gt "$known" ]; then
    fail "the database has $in_db migrations and $previous knows $known, its code would run on a schema it does not know (migrations have no down step); nothing touched, roll back only by restoring a dump, the newest is $(newest_dump)"
  fi
  echo "== rollback $current -> $previous"
  compose previous up -d --wait --remove-orphans || fail "could not go back to $previous, see pnpm release --status"
  site_ok previous || fail "the previous release does not answer either"
  ssh_do "cd $REMOTE && mv .env .env.next && mv .env.previous .env && mv .env.next .env.previous && mv compose.prod.yml compose.next.yml && mv compose.previous.yml compose.prod.yml && mv compose.next.yml compose.previous.yml"
  echo "rolled back to $previous"
  exit 0
fi

if [ -n "$(git status --porcelain)" ]; then
  [ "$MODE" = "--allow-dirty" ] || fail "uncommitted changes; commit them or pass --allow-dirty for a test release"
  RELEASE="$(git rev-parse --short HEAD)-dirty-$(date +%H%M%S)"
  TAG_RELEASE=""
  # The tree of the working copy as it stands, the same files the upload takes.
  index=$(mktemp)
  cp "$(git rev-parse --git-path index)" "$index"
  TREE=$(GIT_INDEX_FILE="$index" git add -A && GIT_INDEX_FILE="$index" git write-tree)
  rm -f "$index"
else
  RELEASE="$(git rev-parse --short HEAD)"
  TAG_RELEASE=1
  TREE=$(git rev-parse 'HEAD^{tree}')
fi
echo "== release $RELEASE, sites: $SITES"
TIMES="${XDG_STATE_HOME:-$HOME/.local/state}/limans-release-times"
if [ -s "$TIMES" ]; then
  echo "   the last releases took"
  tail -5 "$TIMES" | sed 's/^/   /'
fi

VERSIONS="RELEASE=$RELEASE"
BUILDS=()
plan_image V_API limans-api docker/api.Dockerfile
plan_image V_ADMIN limans-admin docker/admin.Dockerfile
for site in $SITES; do
  plan_image "V_$(echo "$site" | tr 'a-z-' 'A-Z_')" "limans-storefront-$site" docker/storefront.Dockerfile "$site" "$PACKER"
done

echo "== gateway before"
gateway_ok || fail "the gateway is down before the release, nothing touched"
[ "$(gateway_version)" -ge 33 ] 2>/dev/null || fail "deploy the gateway v33 first (order fees from the body), nothing touched"
ssh_do "test -f $REMOTE/env/db.env && test -f $REMOTE/env/api.env" || fail "env files are missing in $REMOTE/env"
ssh_do "grep -qx 'GATEWAY_LIVE=true' $REMOTE/env/api.env" || fail "GATEWAY_LIVE=true is missing in $REMOTE/env/api.env"

echo "== site builds here, sources and images on the server"
build_images >"$BUILD_LOG" 2>&1 || {
  tail -30 "$BUILD_LOG"
  fail "the images were not built, nothing switched"
}

echo "== up"
previous=""
has_release=$(ssh_do "test -f $REMOTE/.env && echo yes || echo no")
if [ "$has_release" = yes ]; then
  previous=$(recorded .env RELEASE)
  [ -n "$previous" ] || fail "$REMOTE/.env has no RELEASE line, nothing switched"
  before=$(migrations_in_db || true)
  [[ "$before" =~ ^[0-9]+$ ]] || fail "could not count the migrations in the database ('$before'), nothing switched"
fi
echo "$VERSIONS" | ssh_do "cat >$REMOTE/.env.next && cp $REMOTE/src.next/compose.prod.yml $REMOTE/compose.next.yml"
if ! compose next up -d --wait --remove-orphans || ! site_ok next; then
  compose next logs --tail 30 || true
  if [ -n "$previous" ]; then
    after=$(migrations_in_db || true)
    if [ "$after" = "$before" ]; then
      echo "== back to $previous"
      compose current up -d --wait --remove-orphans || true
    else
      echo "== NOT going back to $previous: the database had $before migrations and has '$after' now, $previous would run on a schema it does not know" >&2
      echo "   $RELEASE is left as it is; roll back only by restoring a dump, the newest is $(newest_dump)" >&2
      # $RELEASE stays recorded as running, so neither a retry nor --rollback puts $previous back on the new schema.
      record_release
    fi
  fi
  fail "release $RELEASE did not come up"
fi
record_release

echo "== caddy"
for file in docker/caddy/*.caddy; do
  name=$(basename "$file")
  if ssh_do "cmp -s $REMOTE/src/$file $CADDY_DIR/$name"; then
    continue
  fi
  restore="if [ -f /tmp/$name.bak ]; then mv /tmp/$name.bak $CADDY_DIR/$name; else rm -f $CADDY_DIR/$name; fi"
  ssh_do "test -f $CADDY_DIR/$name && cp $CADDY_DIR/$name /tmp/$name.bak || rm -f /tmp/$name.bak; cp $REMOTE/src/$file $CADDY_DIR/$name"
  # Validation opens the log files; run by root it creates them owned by root, and the caddy user cannot reload.
  if ! ssh_do "runuser -u caddy -- caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1"; then
    ssh_do "$restore"
    fail "Caddy rejects $name, the old file is back and Caddy was not reloaded"
  fi
  if ! ssh_do "systemctl reload caddy"; then
    ssh_do "$restore"
    fail "Caddy did not reload $name and keeps the old config, the old file is back"
  fi
  echo "   $name updated"
done

echo "== backup schedule"
ssh_do "echo '30 4 * * * root $REMOTE/src/scripts/backup.sh >>$REMOTE/backup.log 2>&1' >/etc/cron.d/limans-backup"

echo "== gateway after"
gateway_ok || fail "the gateway does not answer after the release, check Caddy at once"
# ufw lets only the subnet of the compose network into the gateway port; a recreated network may get another one
compose current exec -T api node -e "\"fetch('http://host.docker.internal:8080/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))\"" ||
  fail "the api does not reach the order gateway on 8080, orders and leads are not sent; compare the subnet of limans_default with the 8080 rule in ufw"

echo "== old images and build cache"
# An empty list of tags to keep would match nothing and every image would go.
ssh_do "cd $REMOTE && cat .env .env.previous 2>/dev/null | sed -n 's/^V_[A-Z0-9_]*=\(.*\)/:\1\$/p' >/tmp/limans-keep && test -s /tmp/limans-keep && docker images --format '{{.Repository}}:{{.Tag}}' | grep '^limans-' | grep -v -f /tmp/limans-keep | xargs -r docker rmi >/dev/null" || true
ssh_do "docker builder prune -f --max-used-space 5GB >/dev/null" || true

if [ -n "$TAG_RELEASE" ]; then
  tag="release-$(date +%Y-%m-%d-%H%M)"
  git tag -a "$tag" -m "API, admin and sites $(echo $SITES), release $RELEASE"
  git push -q origin "$tag"
  echo "== git tag $tag"
fi

took=$(printf '%d:%02d' $((SECONDS / 60)) $((SECONDS % 60)))
mkdir -p "$(dirname "$TIMES")" && echo "$(date '+%Y-%m-%d %H:%M') $RELEASE $took" >>"$TIMES"
echo "released $RELEASE in $took"
