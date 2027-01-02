set -euo pipefail
seed=$(cat evidence/SEED)
cd lab
for family in memory tail dense;do
    {
        sed -e '/^const cases=list(/,$d' -e '/^if(require.main===module)/,$d' "$family.js"
        if [ "$family" = dense ];then printf '%s\n' 'const seed=process.argv[2];'; fi
        cat ../review/probe.js
    } | PANEL=$family node - "$seed" >"../../../build/residue/$family-cost.json"
done
