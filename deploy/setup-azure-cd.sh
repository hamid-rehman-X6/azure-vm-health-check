#!/usr/bin/env bash
# Run once in Azure Cloud Shell (Bash), from a checkout of this repository.
set -euo pipefail

resource_group="${1:-vm-azure-health_group}"
vm_name="${2:-vm-azure-health}"
app_name="github-azure-vm-health-check"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
expected_subject='repo:hamid-rehman-X6@145020711/azure-vm-health-check@1491593338:environment:production'

subscription_id="$(az account show --query id --output tsv)"
tenant_id="$(az account show --query tenantId --output tsv)"
vm_id="$(az vm show --resource-group "$resource_group" --name "$vm_name" --query id --output tsv)"

app_filter="displayName eq '$app_name'"
app_count="$(az ad app list --filter "$app_filter" --query 'length(@)' --output tsv)"
case "$app_count" in
  0) client_id="$(az ad app create --display-name "$app_name" --sign-in-audience AzureADMyOrg --query appId --output tsv)" ;;
  1) client_id="$(az ad app list --filter "$app_filter" --query '[0].appId' --output tsv)" ;;
  *) echo "Multiple applications named $app_name exist; select the intended application before continuing." >&2; exit 1 ;;
esac

if ! principal_id="$(az ad sp show --id "$client_id" --query id --output tsv 2>/dev/null)"; then
  principal_id="$(az ad sp create --id "$client_id" --query id --output tsv)"
fi

role_count="$(az role assignment list --assignee-object-id "$principal_id" --scope "$vm_id" --role 'Virtual Machine Contributor' --query 'length(@)' --output tsv)"
if [[ "$role_count" == 0 ]]; then
  az role assignment create \
    --assignee-object-id "$principal_id" \
    --assignee-principal-type ServicePrincipal \
    --role 'Virtual Machine Contributor' \
    --scope "$vm_id" \
    --output none
fi

existing_subject="$(az ad app federated-credential list --id "$client_id" --query "[?name=='github-production'].subject | [0]" --output tsv)"
if [[ -z "$existing_subject" ]]; then
  az ad app federated-credential create \
    --id "$client_id" \
    --parameters "$script_dir/github-federation.json" \
    --output none
elif [[ "$existing_subject" != "$expected_subject" ]]; then
  echo 'The existing github-production credential has a different subject; inspect it before changing trust.' >&2
  exit 1
fi

printf '\nAzure setup complete. These are identifiers, not passwords:\n'
printf 'AZURE_CLIENT_ID=%s\n' "$client_id"
printf 'AZURE_TENANT_ID=%s\n' "$tenant_id"
printf 'AZURE_SUBSCRIPTION_ID=%s\n' "$subscription_id"
printf '\nRole scope: %s\n' "$vm_id"
printf 'Trust subject: %s\n' "$expected_subject"
printf 'Add the three identifiers as GitHub production environment secrets before enabling CD.\n'
