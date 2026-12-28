#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "$0")/../.." && pwd)
ssh_key=${BAZHOV_SSH_KEY:-"$HOME/.ssh/bazhov_yc"}
terraform_bin=${TERRAFORM_BIN:-terraform}
tf=("$terraform_bin" -chdir="$project_root/infra")
vm_address=$("${tf[@]}" output -raw vm_ssh_address)
host="vmadmin@$vm_address"
ssh_options=(-i "$ssh_key" -o BatchMode=yes -o ConnectTimeout=10)
site_origin=$("${tf[@]}" output -raw site_url)
vm_ip=$("${tf[@]}" output -raw vm_private_ip)
bucket=$("${tf[@]}" output -raw tale_images_bucket)
export_url=$("${tf[@]}" output -raw export_function_url)

# Transfer source/build inputs only; application credentials are generated on the VM.
tar -C "$project_root" --exclude=.git --exclude=node_modules --exclude=.next \
  --exclude=dist --exclude='.env*' --exclude='*.tsbuildinfo' -czf - front back db |
  ssh "${ssh_options[@]}" "$host" 'mkdir -p ~/bazhov-cloud; tar -xzf - -C ~/bazhov-cloud'

scp "${ssh_options[@]}" -r "$project_root/infra/deploy/"{compose.yaml,monitoring.compose.yaml,monitoring,start.sh,start-monitoring.sh} \
  "$host:bazhov-cloud/"

printf '%s\n' "APP_BIND_IP=$vm_ip" "SITE_ORIGIN=$site_origin" "TALE_IMAGES_BUCKET=$bucket" "EXPORT_FUNCTION_URL=$export_url" |
  ssh "${ssh_options[@]}" "$host" 'cat > ~/bazhov-cloud/site.env'

ssh "${ssh_options[@]}" "$host" 'cd ~/bazhov-cloud && bash start.sh && bash start-monitoring.sh'
