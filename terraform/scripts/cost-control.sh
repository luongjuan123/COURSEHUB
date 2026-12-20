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
  local tmp_file
  tmp_file="$(mktemp)"
  trap 'rm -f "${tmp_file}"' RETURN
  echo "Checking ${health_url} ..."
  local code
  for attempt in $(seq 1 12); do
    code="$(curl -sS -o "${tmp_file}" -w "%{http_code}" --max-time 10 "${health_url}" || echo "000")"
    if [[ "${code}" == "200" ]]; then
      cat "${tmp_file}"
      echo ""
      echo "OK: /health returned HTTP 200"
      return 0
    fi
    if [[ "${attempt}" -lt 12 ]]; then
      echo "Attempt ${attempt}/12 returned HTTP ${code}; retrying in 5s..."
      sleep 5
    fi
  done
  cat "${tmp_file}" || true
  echo ""
  echo "ERROR: Expected HTTP 200 from /health, got ${code}" >&2
  exit 1
}

list_resources() {
  echo "=== [1/7] Cloud Run Services (${REGION}) ==="
  gcloud run services list --project="${PROJECT_ID}" --region="${REGION}"
  echo ""
  echo "=== [2/7] Cloud Run Jobs (${REGION}) ==="
  gcloud run jobs list --project="${PROJECT_ID}" --region="${REGION}"
  echo ""
  echo "=== [3/7] Cloud SQL Instances ==="
  gcloud sql instances list --project="${PROJECT_ID}" --format="table(name,region,databaseVersion,settings.tier,settings.activationPolicy,state)"
  echo ""
  echo "=== [4/7] Cloud Storage Buckets ==="
  gcloud storage buckets list --project="${PROJECT_ID}" --format="table(name,location,storageClass,iamConfiguration.publicAccessPrevention)"
  echo ""
  echo "=== [5/7] Artifact Registry Repositories (${REGION}) ==="
  gcloud artifacts repositories list --project="${PROJECT_ID}" --location="${REGION}"
  echo ""
  echo "=== [6/7] Secret Manager Secrets ==="
  gcloud secrets list --project="${PROJECT_ID}" --format="table(name,createTime)"
  echo ""
  echo "=== [7/7] Static External IP Addresses & Compute Disks ==="
  gcloud compute addresses list --project="${PROJECT_ID}"
  gcloud compute disks list --project="${PROJECT_ID}"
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
    if [[ -f "${TF_DIR}/terraform.tfvars" ]]; then
      TF_PROJECT="$(grep -E '^[[:space:]]*project_id[[:space:]]*=' "${TF_DIR}/terraform.tfvars" | head -n1 | sed -E 's/.*=[[:space:]]*"([^"]+)".*/\1/')"
      if [[ -n "${TF_PROJECT}" && "${TF_PROJECT}" != "${PROJECT_ID}" ]]; then
        echo "ERROR: Requested PROJECT_ID '${PROJECT_ID}' does not match terraform.tfvars project_id '${TF_PROJECT}'." >&2
        exit 1
      fi
    fi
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
