#!/usr/bin/env bash
# Run the GitHub CI gate on this machine, and optionally deploy to Cloud Run the way the
# CI deploy job does. Use it when GitHub Actions is unavailable (e.g. monthly minutes used up).
#
# Usage:
#   npm run ci:local                     # every CI check that can run here
#   npm run ci:local -- --fast           # skip e2e, coverage, docker
#   npm run ci:local -- --only=build,e2e # just these steps
#   npm run ci:local -- --deploy         # checks, then rules + image + Cloud Run + smoke + tag
#   npm run ci:local -- --deploy-only    # skip checks (only after a green run)
#
# Steps: semver typecheck i18n rules-lint coverage audit build csp bundle e2e e2e-arcade rules-test
#        gitleaks bandit semgrep docker trivy
# Tools that are missing locally (Java 21, Trivy, Semgrep, Bandit) are skipped with a warning.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

PROJECT="${GCP_PROJECT:-mohammed-sufyan-portfolio}"
REGION="${GCP_REGION:-us-central1}"
SERVICE="${CLOUD_RUN_SERVICE:-mohammed-sufyan-portfolio}"

FAST=0
DEPLOY=0
DEPLOY_ONLY=0
KEEP_GOING=0
ONLY=""
for arg in "$@"; do
  case "$arg" in
    --fast) FAST=1 ;;
    --deploy) DEPLOY=1 ;;
    --deploy-only) DEPLOY=1; DEPLOY_ONLY=1 ;;
    --keep-going) KEEP_GOING=1 ;;
    --only=*) ONLY=",${arg#--only=}," ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YELLOW=$'\033[33m'; RESET=$'\033[0m'
else
  BOLD=""; RED=""; GREEN=""; YELLOW=""; RESET=""
fi

# Homebrew git first: the macOS one is too old for some hooks.
[[ -d /opt/homebrew/bin ]] && export PATH="/opt/homebrew/bin:${PATH}"
# The Firestore emulator needs Java 21; Homebrew's keg is not on PATH by default.
for jdk in /opt/homebrew/opt/openjdk@21 /usr/local/opt/openjdk@21; do
  if [[ -x "${jdk}/bin/java" ]]; then
    export JAVA_HOME="${jdk}"
    export PATH="${jdk}/bin:${PATH}"
    break
  fi
done
# Playwright's default cache, so a sandboxed shell does not look somewhere empty.
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/Library/Caches/ms-playwright}"

# Checks run with a clean environment like GitHub CI (real keys in .env change test outcomes);
# only the deploy steps load .env.
load_env() {
  if [[ -f .env ]]; then
    set -a
    # shellcheck disable=SC1091
    . ./.env
    set +a
  fi
}

LOG_DIR="${TMPDIR:-/tmp}/ci-local-$(date +%Y%m%d-%H%M%S)"
mkdir -p "${LOG_DIR}"
RESULTS=()
FAILED=0

wanted() {
  [[ -z "${ONLY}" ]] || [[ "${ONLY}" == *",$1,"* ]]
}

record() {
  RESULTS+=("$1|$2|$3")
}

skip() {
  echo "${YELLOW}↷ $1 skipped: $2${RESET}"
  record "$1" SKIP "$2"
}

# step <name> <command...> — output goes to a log; the tail is shown on failure.
step() {
  local name="$1"; shift
  wanted "${name}" || return 0
  local log="${LOG_DIR}/${name}.log"
  local started=$SECONDS
  echo "${BOLD}▶ ${name}${RESET}"
  if "$@" >"${log}" 2>&1; then
    echo "${GREEN}✔ ${name} ($((SECONDS - started))s)${RESET}"
    record "${name}" PASS "$((SECONDS - started))s"
  else
    echo "${RED}✘ ${name} failed — last lines of ${log}:${RESET}"
    tail -n 40 "${log}"
    record "${name}" FAIL "${log}"
    FAILED=1
    if [[ "${KEEP_GOING}" -eq 0 ]]; then
      summary
      exit 1
    fi
  fi
}

summary() {
  echo
  echo "${BOLD}Local CI summary${RESET} (logs: ${LOG_DIR})"
  local row name status detail colour
  for row in "${RESULTS[@]}"; do
    IFS='|' read -r name status detail <<<"${row}"
    case "${status}" in
      PASS) colour="${GREEN}" ;;
      FAIL) colour="${RED}" ;;
      *) colour="${YELLOW}" ;;
    esac
    printf '  %s%-5s%s %-11s %s\n' "${colour}" "${status}" "${RESET}" "${name}" "${detail}"
  done
}

version() {
  node -p "require('./package.json').version.replace(/^v/i,'').trim()"
}

check_semver() {
  local v; v="$(version)"
  [[ "${v}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "package.json version must be X.Y.Z (got ${v})"; return 1; }
  if git ls-remote --exit-code --tags origin "refs/tags/v${v}" >/dev/null 2>&1; then
    echo "v${v} is already released. Bump package.json and the README badge."
    return 1
  fi
  echo "OK: v${v} is not released yet."
}

check_indexes() {
  node -e "
    const parsed = JSON.parse(require('fs').readFileSync('firestore.indexes.json', 'utf8'));
    if (!parsed || !Array.isArray(parsed.indexes)) throw new Error('indexes must be an array');
    parsed.indexes.forEach((idx, i) => {
      if (!idx.collectionGroup || !Array.isArray(idx.fields) || idx.fields.length < 1) {
        throw new Error('indexes[' + i + '] missing collectionGroup/fields');
      }
    });
    console.log('OK: firestore.indexes.json (' + parsed.indexes.length + ' indexes)');
  "
}

rules_lint() {
  npm run lint:rules && check_indexes
}

coverage() {
  node scripts/write-vite-public-env.mjs --stub && npm run test:coverage
}

# Scan what git would ship (tracked + new unignored files), not local .env or caches.
gitleaks_tracked() {
  local bin src
  bin="$(command -v gitleaks || ./scripts/ensure-gitleaks.sh)" || return 1
  src="$(mktemp -d)"
  git ls-files -z --cached --others --exclude-standard \
    | xargs -0 -I{} sh -c 'test -f "{}" && printf "%s\0" "{}"' \
    | tar --null -T - -cf - | tar -xf - -C "${src}"
  "${bin}" detect --no-git --source "${src}" --redact --config .gitleaks.toml
  local status=$?
  rm -rf "${src}"
  return "${status}"
}

bandit_scan() {
  local files=()
  while IFS= read -r f; do files+=("$f"); done < <(git ls-files '*.py')
  if [[ "${#files[@]}" -eq 0 ]]; then
    echo "No tracked Python sources."
    return 0
  fi
  bandit -ll -r "${files[@]}"
}

semgrep_scan() {
  semgrep scan --config p/javascript --config p/typescript --config p/security-audit --error \
    --exclude=node_modules --exclude=dist --exclude=dev-dist --exclude=coverage --exclude=build \
    --exclude=.tools --exclude=e2e --exclude=tmp .
}

# docker_build <tag> [stub] — "stub" builds with empty public keys (checks run without .env).
docker_build() {
  docker build --platform=linux/amd64 \
    --build-arg "VITE_PUBLIC_ENV_STUB=$([[ "${2:-}" == stub ]] && echo true || echo false)" \
    --build-arg "VITE_FIREBASE_API_KEY=${VITE_FIREBASE_API_KEY:-}" \
    --build-arg "VITE_TURNSTILE_SITE_KEY=${VITE_TURNSTILE_SITE_KEY:-}" \
    --build-arg "VITE_RECAPTCHA_SITE_KEY=${VITE_RECAPTCHA_SITE_KEY:-}" \
    -t "$1" .
}

java_major() {
  java -version 2>&1 | awk -F'"' '/version/ {split($2, v, "."); print (v[1] == "1" ? v[2] : v[1]); exit}'
}

run_checks() {
  step semver check_semver
  step typecheck npm run lint
  step i18n npm run i18n:extract -- --check
  step rules-lint rules_lint
  if [[ "${FAST}" -eq 1 ]]; then
    step unit npm test
  else
    # Coverage runs the whole unit suite, so a separate `npm test` would only repeat it.
    step coverage coverage
  fi
  step audit npm run security:audit
  step build npm run build
  step csp npm run ci:csp-smoke
  step bundle npm run ci:bundle-size
  if [[ "${FAST}" -eq 1 ]]; then
    wanted e2e && skip e2e "--fast"
    wanted e2e-arcade && skip e2e-arcade "--fast"
  else
    step e2e env CI=true npm run test:e2e
    step e2e-arcade env CI=true npm run test:e2e:arcade
  fi

  if wanted rules-test; then
    local jv; jv="$(java_major 2>/dev/null || echo 0)"
    if [[ "${jv:-0}" -ge 21 ]]; then
      step rules-test npm run test:rules
    else
      skip rules-test "needs Java 21 (found ${jv:-none}); run it before changing firestore.rules"
    fi
  fi

  step gitleaks gitleaks_tracked
  if wanted bandit; then
    if command -v bandit >/dev/null; then step bandit bandit_scan; else skip bandit "not installed"; fi
  fi
  if wanted semgrep; then
    if command -v semgrep >/dev/null; then step semgrep semgrep_scan; else skip semgrep "not installed (pip install semgrep)"; fi
  fi

  if [[ "${FAST}" -eq 1 ]]; then
    wanted docker && skip docker "--fast"
  elif wanted docker && [[ "${DEPLOY}" -eq 0 ]]; then
    step docker docker_build sufyan-portfolio:ci stub
    if wanted trivy; then
      if command -v trivy >/dev/null; then
        step trivy trivy image --exit-code 1 --ignore-unfixed --severity CRITICAL,HIGH --scanners vuln sufyan-portfolio:ci
      else
        skip trivy "not installed (brew install trivy)"
      fi
    fi
  fi
}

deploy_rules() {
  GOOGLE_CLOUD_QUOTA_PROJECT="${PROJECT}" npx --yes firebase-tools@15 deploy \
    --only firestore:rules,firestore:indexes --project "${PROJECT}" --non-interactive
}

push_and_deploy() {
  : "${VITE_FIREBASE_API_KEY:?VITE_FIREBASE_API_KEY must be set (in .env) for production builds}"
  docker_build "$1" && docker push "$1" &&
    gcloud run deploy "${SERVICE}" --project="${PROJECT}" --region="${REGION}" --image="$1" --quiet
}

smoke() {
  local base
  base="$(gcloud run services describe "${SERVICE}" --project="${PROJECT}" --region="${REGION}" --format='value(status.url)')"
  [[ -n "${base}" ]] || { echo "Cloud Run service URL missing"; return 1; }
  sleep 10
  local expected; expected="$(version)"
  BASE_URL="${base}" EXPECTED="${expected}" python3 - <<'PY'
import json, os, re, urllib.request

base = os.environ["BASE_URL"].rstrip("/")
def get(path):
    with urllib.request.urlopen(base + path, timeout=60) as r:
        return r.read().decode()

uptime, health, status, chat = (json.loads(get(p)) for p in ("/api/uptime", "/api/health", "/api/status", "/api/chat/status"))
assert uptime.get("ok") is True, uptime
assert health.get("ok") is True, health
assert health.get("sessionSecretConfigured") is True, health
assert health.get("turnstileConfigured") is True, health
assert health.get("distributedStore") == "redis", health
assert health.get("incidentMode") is False, "live site is in incident mode: switched on by the owner, or Redis was unreachable at startup (redeploy the same image)"
assert status.get("ok") is True and status.get("version") == health.get("version"), (status, health)
assert chat.get("ok") is True, chat
assert health.get("version") == os.environ["EXPECTED"], ("live version", health.get("version"))
m = re.search(r'src="(/assets/[^"]+\.js)"', get("/"))
assert m, "main JS asset missing from index HTML"
assert re.search(r'apiKey:(?:`AIza|"AIza)', get(m.group(1))), "bundle is missing the Firebase apiKey"
print("smoke ok", health.get("versionLabel"), base)
PY
}

tag_release() {
  local tag; tag="v$(version)"
  if git ls-remote --exit-code --tags origin "refs/tags/${tag}" >/dev/null 2>&1; then
    echo "${tag} already exists on origin."
  else
    git tag -a "${tag}" -m "Portfolio site ${tag} (post-deploy)" && git push origin "refs/tags/${tag}" || return 1
  fi
  if command -v gh >/dev/null && ! gh release view "${tag}" >/dev/null 2>&1; then
    gh release create "${tag}" --title "Portfolio ${tag}" --verify-tag \
      --notes "Production release ${tag} after a local CI run, Cloud Run deploy, and smoke."
  fi
}

# The release is already live, so a failed clean-up is only a warning.
cleanup_images() {
  local log="${LOG_DIR}/cleanup.log"
  echo "${BOLD}▶ cleanup${RESET}"
  if PROJECT="${PROJECT}" REGION="${REGION}" SERVICE="${SERVICE}" \
    node scripts/cleanup-images.mjs --delete >"${log}" 2>&1; then
    tail -n 1 "${log}"
    record cleanup PASS "old images removed"
  else
    tail -n 5 "${log}"
    skip cleanup "failed, old images remain (${log})"
  fi
}

run_deploy() {
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "${RED}Refusing to deploy with uncommitted changes to tracked files.${RESET}"
    exit 1
  fi
  local branch; branch="$(git rev-parse --abbrev-ref HEAD)"
  if [[ "${branch}" != "main" ]]; then
    echo "${RED}Deploy from main (currently on ${branch}).${RESET}"
    exit 1
  fi
  git fetch origin main --quiet
  if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
    echo "${RED}Local main differs from origin/main. Pull or push first.${RESET}"
    exit 1
  fi
  load_env
  local image="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE}:$(git rev-parse HEAD)"
  ONLY=""
  KEEP_GOING=0
  step deploy-rules deploy_rules
  step deploy push_and_deploy "${image}"
  step smoke smoke
  step tag tag_release
  cleanup_images
}

if [[ "${DEPLOY_ONLY}" -eq 0 ]]; then
  run_checks
fi
if [[ "${DEPLOY}" -eq 1 && "${FAILED}" -eq 0 ]]; then
  run_deploy
fi
summary
exit "${FAILED}"
