#!/usr/bin/env bash
# Image size + HTTP startup gate for the CI-built mfe-signup image (no remote container, no manifest entry:
# this app is its own host page, LLD §2.3).
set -euo pipefail

IMAGE="${IMAGE:-mfe-signup-ci-test}"
MAX_MB="${MAX_MB:-200}"
PORT="${PORT:-18080}"
CID=""

cleanup() {
  if [ -n "${CID}" ]; then
    docker rm -f "${CID}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

echo "::group::Image size check (linux/amd64)"
size=$(docker image inspect "${IMAGE}" --format='{{.Size}}')
mb=$((size / 1024 / 1024))
echo "Image size: ${mb} MB (limit: ${MAX_MB} MB)"
if [ "${mb}" -gt "${MAX_MB}" ]; then
  echo "::error file=Dockerfile,title=Image size::Image is ${mb} MB, exceeds ${MAX_MB} MB limit — check COPY instructions for accidental inclusions (node_modules, .git)"
  exit 1
fi
echo "::endgroup::"

echo "::group::Startup gate"
CID=$(docker run -d --rm -p "127.0.0.1:${PORT}:8080" "${IMAGE}")
ready=0
for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:${PORT}/healthz" | grep -q 'ok'; then
    ready=1
    break
  fi
  sleep 1
done
if [ "${ready}" -ne 1 ]; then
  echo "::error file=nginx/default.conf,title=Startup gate::Container did not serve /healthz within 30s"
  docker logs "${CID}" || true
  exit 1
fi

index_code=$(curl -s -o /tmp/mfe-signup-index.html -w '%{http_code}' "http://127.0.0.1:${PORT}/")
map_count=$(docker exec "${CID}" sh -c 'find /usr/share/nginx/html -name "*.map" | wc -l')
echo "GET / -> ${index_code}"
echo "Source maps in image: ${map_count}"
if [ "${index_code}" != "200" ] || ! grep -q 'id="app"' /tmp/mfe-signup-index.html; then
  echo "::error file=index.html,title=Startup gate::The sign-up document was not served"
  exit 1
fi
if [ "${map_count}" -ne 0 ]; then
  echo "::error file=Dockerfile,title=Startup gate::${map_count} source maps were shipped in the image"
  exit 1
fi
echo "::endgroup::"

echo "::group::Smoke suite (test/smoke, image mode)"
if [ -d node_modules ]; then
  SMOKE_BASE_URL="http://127.0.0.1:${PORT}" npm run -s test:smoke
else
  echo "node_modules not installed: skipping the smoke suite (run npm ci first)"
fi
echo "::endgroup::"

echo "::group::SPA rule"
# platform-reactcommon examples/cloudfront/spa-rewrite.js, as nginx/default.conf applies it. /api must never
# be answered with the page: a mis-routed sign-up call has to fail loudly (LLD §14.2).
for check in \
  "200 /" \
  "200 /anything/else" \
  "200 /users/john.doe" \
  "404 /assets/missing.js" \
  "404 /missing.css" \
  "404 /config/missing.json" \
  "404 /api/v1/signup/session" \
  "404 /otel/v1/traces" \
  "404 /csp-report" \
  "404 /.env"; do
  want=${check%% *}
  path=${check#* }
  got=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}${path}")
  echo "${path}: ${got}"
  if [ "${got}" != "${want}" ]; then
    echo "::error file=nginx/default.conf,title=SPA rule::${path} answered ${got}, want ${want}"
    exit 1
  fi
done
echo "::endgroup::"

echo "::group::Runtime config"
config_type=$(curl -s -o /dev/null -w '%{content_type}' "http://127.0.0.1:${PORT}/config/runtime.json")
echo "content-type: ${config_type}"
if ! curl -sf "http://127.0.0.1:${PORT}/config/runtime.json" | grep -q '"signInUrl"' || [[ "${config_type}" != application/json* ]]; then
  echo "::error file=nginx/default.conf,title=Runtime config::/config/runtime.json is missing, has no auth.signInUrl, or is not served as JSON"
  exit 1
fi
echo "::endgroup::"

echo "::group::Security headers"
doc_headers=$(curl -s -D - -o /dev/null "http://127.0.0.1:${PORT}/")
echo "${doc_headers}"
for header in \
  "Content-Security-Policy: default-src 'none'" \
  "script-src 'self' https://challenges.cloudflare.com" \
  "require-trusted-types-for 'script'" \
  "frame-ancestors https://" \
  "X-Content-Type-Options: nosniff" \
  "Referrer-Policy: strict-origin-when-cross-origin"; do
  if ! grep -qiF "${header}" <<<"${doc_headers}"; then
    echo "::error file=nginx/document-headers.conf,title=Security headers::The document is missing '${header}'"
    exit 1
  fi
done
if grep -qi '^X-Frame-Options:' <<<"${doc_headers}"; then
  echo "::error file=nginx/document-headers.conf,title=Security headers::X-Frame-Options must not be set: frame-ancestors names the one origin that may frame the page"
  exit 1
fi
if grep -qi 'js.stripe.com' <<<"${doc_headers}"; then
  echo "::error file=nginx/security.d/csp.conf,title=Security headers::The default image CSP must not allow Stripe (paid sign-up is off by default)"
  exit 1
fi
if grep -qi '^Server: nginx/' <<<"${doc_headers}"; then
  echo "::error file=nginx/default.conf,title=Security headers::nginx reveals its version (server_tokens)"
  exit 1
fi
echo "::endgroup::"

{
  echo "### Smoke test results"
  echo "- ✅ Startup gate: \`/healthz\` and \`/\` returned 200"
  echo "- 📦 Image size (linux/amd64): **${mb} MB** (limit: ${MAX_MB} MB)"
  echo "- 🔍 [Security (Trivy SARIF results)](https://github.com/${GITHUB_REPOSITORY:-BCBP-SOLUTIONS-FZC-LLC/mfe-signup}/security/code-scanning)"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
