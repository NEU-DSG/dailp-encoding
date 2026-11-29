(
  set -euo pipefail

  ECR_URI="$(terraform -chdir=infra/terraform/foundation output -json foundation |
    jq -er '.ecr_repository_url')"
  TAG="graphql-$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%M%SZ)"

  aws ecr get-login-password --region us-east-1 |
    docker login --username AWS --password-stdin "${ECR_URI%%/*}"

  docker buildx build --platform linux/amd64 \
    -f graphql/Dockerfile --target release \
    -t "${ECR_URI}:${TAG}" --push .

  DIGEST="$(aws ecr describe-images --region us-east-1 \
    --repository-name "${ECR_URI#*/}" \
    --image-ids "imageTag=${TAG}" \
    --query 'imageDetails[0].imageDigest' --output text)"

  printf 'GraphQL image: %s@%s\n' "$ECR_URI" "$DIGEST"
)
