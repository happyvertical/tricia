#!/usr/bin/env bash
# Makes CloudFront serve the site's own 404 page (/404.html) for unknown URLs.
#
# The site bucket is private behind CloudFront, so S3 answers 403 (not 404) for a missing key and
# visitors see raw S3 XML. This sets custom error responses on the distribution: 403 and 404 both
# return /404.html with status 404.
#
# Needs the aws CLI, jq and credentials that may read and update the distribution
# (cloudfront:GetDistributionConfig, cloudfront:UpdateDistribution). The deploy role in
# deploy-site.yaml only invalidates the cache, so this is run by hand, once.
#
#   DISTRIBUTION_ID=E123... tools/cloudfront/set-error-pages.sh            # apply
#   DISTRIBUTION_ID=E123... tools/cloudfront/set-error-pages.sh --dry-run  # show the new config
#   CONFIG_FILE=sample.json tools/cloudfront/set-error-pages.sh --dry-run  # offline, no AWS calls
set -euo pipefail

dry_run=false
[ "${1:-}" = "--dry-run" ] && dry_run=true

command -v jq >/dev/null || { echo "jq is required" >&2; exit 1; }

responses='{
  "Quantity": 2,
  "Items": [
    {"ErrorCode": 403, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60},
    {"ErrorCode": 404, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60}
  ]
}'

if [ -n "${CONFIG_FILE:-}" ]; then
  # Offline: CONFIG_FILE holds the output of `aws cloudfront get-distribution-config`.
  raw=$(cat "$CONFIG_FILE")
else
  : "${DISTRIBUTION_ID:?set DISTRIBUTION_ID}"
  raw=$(aws cloudfront get-distribution-config --id "$DISTRIBUTION_ID")
fi

etag=$(jq -r '.ETag' <<<"$raw")
new=$(jq --argjson r "$responses" '.DistributionConfig | .CustomErrorResponses = $r' <<<"$raw")

if jq -e --argjson r "$responses" '.DistributionConfig.CustomErrorResponses == $r' <<<"$raw" >/dev/null; then
  echo "already set: 403 and 404 return /404.html"
  exit 0
fi

if $dry_run || [ -n "${CONFIG_FILE:-}" ]; then
  jq '.CustomErrorResponses' <<<"$new"
  echo "dry run: nothing was changed"
  exit 0
fi

aws cloudfront update-distribution --id "$DISTRIBUTION_ID" --if-match "$etag" \
  --distribution-config "$new" >/dev/null
echo "updated $DISTRIBUTION_ID: 403 and 404 return /404.html; allow a few minutes to deploy"
