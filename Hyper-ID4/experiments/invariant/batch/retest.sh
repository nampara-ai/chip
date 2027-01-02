set -euo pipefail
cd batch
sed 's@require(.*web/invariant.js.*)@require("./compose.js")@' ../transfer/check.js | node - "$1"
