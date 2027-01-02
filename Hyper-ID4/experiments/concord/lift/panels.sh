set -euo pipefail
cd lift
for name in signal grid; do
  sed 's@require("../web/concord.js")@require("./compile.js")@;s@if(require.main===module)@@' ../lab/"$name".js | node - "$1" >../../../build/concord/"$2-$name".json
done
