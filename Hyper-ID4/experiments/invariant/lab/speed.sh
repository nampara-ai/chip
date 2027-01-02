set -euo pipefail
cd lab
{
  sed -e 's@../web/residue.js@../web/invariant.js@' -e 's/process.argv.length!==3/process.argv.length<3/' -e '/^const observable=/,$d' ../../residue/transfer/check.js
  printf '%s\n' 'require("./speed.js").run({generate:(_,i)=>{const d=build(i);return {...d,spec:{nodes:d.nodes,wires:d.wires},start:d.s}},oracle:reference});'
} | node - "$(cat ../../residue/evidence/TRANSFER_SEED)" "$@"
