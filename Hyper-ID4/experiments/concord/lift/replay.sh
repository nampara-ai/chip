set -euo pipefail
cd lift
sed 's@require("../web/concord.js")@require("./compile.js")@' ../transfer/check.js | node - "$1"
