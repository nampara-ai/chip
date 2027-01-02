set -euo pipefail
cd batch
{
  sed -e 's@require(.*web/invariant.js.*)@require("./compose.js")@' -e '/^const groups=/,$d' ../transfer/check.js
  cat price.js
} | node - "$@"
