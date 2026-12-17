#!/usr/bin/env bash
# Run on the existing K3s node after verifying SHA256SUMS in a new release.
set -euo pipefail
id=${1:?release directory name}
previous=${2:?expected previous release}
host=${3:?public hostname}
[[ $id =~ ^[a-z0-9-]{8,32}$ && $previous =~ ^[a-z0-9-]{8,32}$ && $host =~ ^[a-z0-9.-]+$ ]]
[[ $id != "$previous" ]]
base=/opt/elsewhere3d
cd "$base/releases/$id"
sha256sum --quiet -c SHA256SUMS
test -s "$base/setup/game-$previous.yaml"
k(){ kubectl -n elsewhere3d "$@"; }
check_previous(){
  local live
  live=$(k get deployment game -o 'jsonpath={.spec.template.spec.volumes[?(@.name=="release")].hostPath.path}')
  [[ $live == "$base/releases/$previous" ]] || { echo "Deployment changed, recheck the release" >&2; exit 1; }
}
check_previous
manifest="$base/setup/game-$id.yaml"
sed -e "s/GAME_HOST/$host/g" -e "s/RELEASE_ID/$id/g" deploy/game.yaml > "$manifest"
k apply --dry-run=server -f "$manifest" >/dev/null
# Preserve the scheduled backup directory. Run this trial against a distinct
# snapshot, using the same read-only live volume and network deny policy.
job=before-$id-$(date -u +%s)
k create job "$job" --from=cronjob/snapshots --dry-run=client -o json |
python3 -c '
import json,sys
job=json.load(sys.stdin)
spec=job["spec"]["template"]["spec"]
job["spec"]["backoffLimit"]=0
for v in spec["volumes"]:
    if v["name"]=="release":v["hostPath"]["path"]=sys.argv[1]
spec["volumes"].append({"name":"trial","emptyDir":{"sizeLimit":"1152Mi"}})
c=spec["containers"][0]
c["volumeMounts"].append({"name":"trial","mountPath":"/tmp"})
assert any(v["name"]=="worlds" and v["readOnly"] for v in c["volumeMounts"])
c["command"]=["node","/app/tools/check-release.mjs","/data","/snapshots/"+sys.argv[2]]
c["resources"]["limits"]={"cpu":"2","memory":"2Gi"}
print(json.dumps(job))
' "$PWD" "$job" | k create -f -
for i in {1..100}; do
  status=$(k get job "$job" -o 'jsonpath={.status.conditions[*].type}')
  [[ "$status" == *Complete* ]] && break
  [[ "$status" == *Failed* ]] && break
  sleep 3
done
k logs "job/$job" --tail=10
[[ "$status" == *Complete* ]] || { echo "Preflight failed, previous deployment retained" >&2; exit 1; }
echo "Backup verified in /snapshots/$job"
[[ ${4:-} == --activate ]] || exit 0
check_previous
# The old service may not expose occupancy metrics. An established client
# on port 4173 blocks the change. Short HTTP probes can require a retry.
k exec deploy/game -- sh -c "cat /proc/net/tcp /proc/net/tcp6" |
awk '$2 ~ /:104D$/ && $4=="01"{n++} END{if(n){print "Connections active, deferring rollout";exit 1}}'
k apply -f "$manifest"
k rollout status deployment/game --timeout=150s
curl --retry 4 --retry-delay 2 -fsS "https://$host/healthz"
echo "Serving $id. Verify two independent clients and check the backup job path."
