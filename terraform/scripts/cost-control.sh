#!/usr/bin/env bash
# ==============================================================================
# CourseHub Cloud — GCP Cost Control & Resource Lifecycle Script (Owned by TV1)
# ==============================================================================
# Phục vụ quy trình tiết kiệm chi phí ngoài giờ chấm (Tuần 8) và dọn sạch
# toàn bộ tài nguyên tính phí sau khi bảo vệ xong (Tuần 10 / Mục 6.2 Tiêu chí 11).
#
# Cách dùng:
#   ./terraform/scripts/cost-control.sh status <GCP_PROJECT_ID>
#   ./terraform/scripts/cost-control.sh pause-db <GCP_PROJECT_ID> [INSTANCE_NAME]
#   ./terraform/scripts/cost-control.sh resume-db <GCP_PROJECT_ID> [INSTANCE_NAME] [SERVICE_URL]
#   ./terraform/scripts/cost-control.sh verify-health <SERVICE_URL>
#   ./terraform/scripts/cost-control.sh destroy-all <GCP_PROJECT_ID>
# ==============================================================================

set -euo pipefail

CMD="${1:-}"
PROJECT_ID="${2:-}"
REGION="${GCP_REGION:-asia-southeast1}"
DEFAULT_DB_INSTANCE="coursehub-cloud-pg16"

usage() {
  cat <<EOF
Usage:
  $0 status <PROJECT_ID>
  $0 pause-db <PROJECT_ID> [DB_INSTANCE]
  $0 resume-db <PROJECT_ID> [DB_INSTANCE] [SERVICE_URL]
  $0 verify-health <SERVICE_URL>
  $0 destroy-all <PROJECT_ID>
EOF
  exit 1
}

require_project() {
  if [[ -z "${PROJECT_ID}" ]]; then
    echo "ERROR: Missing <PROJECT_ID>." >&2
    usage
  fi
}

check_health() {
  local base_url="${1:-}"
  if [[ -z "${base_url}" ]]; then
    echo "ERROR: Missing <SERVICE_URL>." >&2
    exit 1
  fi
  local health_url="${base_url%/}/health"
  echo "Checking ${health_url} ..."
  local code
  code="$(curl -sS -o /tmp/coursehub-health.json -w "%{http_code}" "${health_url}")"
  cat /tmp/coursehub-health.json
  echo ""
  if [[ "${code}" != "200" ]]; then
    echo "ERROR: Expected HTTP 200 from /health, got ${code}" >&2
    exit 1
  fi
  echo "OK: /health returned HTTP 200"
}

list_resources() {
  echo "=== [1/5] Cloud Run Services (${REGION}) ==="
  gcloud run services list --project="${PROJECT_ID}" --region="${REGION}" || true
  echo ""
  echo "=== [2/5] Cloud SQL Instances ==="
  gcloud sql instances list --project="${PROJECT_ID}" --format="table(name,region,databaseVersion,settings.tier,settings.activationPolicy,state)" || true
  echo ""
  echo "=== [3/5] Cloud Storage Buckets ==="
  gcloud storage buckets list --project="${PROJECT_ID}" --format="table(name,location,storageClass,iamConfiguration.publicAccessPrevention)" || true
  echo ""
  echo "=== [4/5] Artifact Registry Repositories (${REGION}) ==="
  gcloud artifacts repositories list --project="${PROJECT_ID}" --location="${REGION}" || true
  echo ""
  echo "=== [5/5] Static External IP Addresses ==="
  gcloud compute addresses list --project="${PROJECT_ID}" || true
}

case "${CMD}" in
  status)
    require_project
    list_resources
    ;;
  pause-db)
    require_project
    DB_INSTANCE="${3:-${DEFAULT_DB_INSTANCE}}"
    echo "Stopping Cloud SQL instance '${DB_INSTANCE}' to save cost (activation-policy=NEVER)..."
    gcloud sql instances patch "${DB_INSTANCE}" \
      --project="${PROJECT_ID}" \
      --activation-policy=NEVER \
      --quiet
    echo "Cloud SQL paused. Run '$0 resume-db ${PROJECT_ID} ${DB_INSTANCE}' before demo/grading."
    ;;
  resume-db)
    require_project
    DB_INSTANCE="${3:-${DEFAULT_DB_INSTANCE}}"
    SERVICE_URL="${4:-}"
    echo "Starting Cloud SQL instance '${DB_INSTANCE}' (activation-policy=ALWAYS)..."
    gcloud sql instances patch "${DB_INSTANCE}" \
      --project="${PROJECT_ID}" \
      --activation-policy=ALWAYS \
      --quiet
    if [[ -n "${SERVICE_URL}" ]]; then
      check_health "${SERVICE_URL}"
    fi
    ;;
  verify-health)
    check_health "${2:-}"
    ;;
  destroy-all)
    require_project
    SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    TF_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
    echo "Running terraform destroy in ${TF_DIR} ..."
    terraform -chdir="${TF_DIR}" destroy -auto-approve
    echo ""
    echo "=== Post-Destroy Verification (Confirm zero billable resources remain) ==="
    list_resources
    ;;
  *)
    usage
    ;;
esac
