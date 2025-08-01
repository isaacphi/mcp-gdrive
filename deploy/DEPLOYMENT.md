# MCP Google Drive Server - Container Deployment Guide

This guide covers deploying the MCP Google Drive server using Docker and Kubernetes/Helm.

## 🐳 Container Deployment

### Prerequisites

1. **Google Cloud Setup** (same as original):
   - [Create a new Google Cloud project](https://console.cloud.google.com/projectcreate)
   - [Enable the Google Drive API](https://console.cloud.google.com/workspace-api/products)
   - [Configure an OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent)
   - Add OAuth scopes: `https://www.googleapis.com/auth/drive.readonly`, `https://www.googleapis.com/auth/spreadsheets`
   - Enable [Google Sheets API](https://console.cloud.google.com/apis/api/sheets.googleapis.com/) and [Google Docs API](https://console.cloud.google.com/marketplace/product/google/docs.googleapis.com)
   - [Create an OAuth Client ID](https://console.cloud.google.com/apis/credentials/oauthclient) for "Desktop App"

2. **Container Runtime**:
   - Docker or compatible container runtime
   - Kubernetes cluster (for Helm deployment)

### Authentication Setup for Containers

#### Option 1: Pre-authenticate tokens (Recommended)

1. **Run initial authentication locally**:
   ```bash
   # Clone and build the project locally first
   npm install
   npm run build
   
   # Set up environment variables
   cp .env.example .env
   # Edit .env with your actual CLIENT_ID and CLIENT_SECRET
   
   # Create credentials directory and add OAuth keys
   mkdir -p ./local-creds
   cp gcp-oauth.keys.json ./local-creds/
   
   # Set credentials directory for local testing
   export GDRIVE_CREDS_DIR="./local-creds"
   
   # Run once to authenticate and get tokens
   node ./dist/index.js
   ```

2. **Extract the generated credentials**:
   ```bash
   # After successful authentication, you'll have:
   ls ./local-creds/
   # gcp-oauth.keys.json
   # .gdrive-server-credentials.json
   ```

3. **Use these in container deployment** (see Kubernetes section below).

#### Option 2: Service Account (Future Enhancement)

*Note: Current implementation uses OAuth2. Service Account support could be added for fully automated deployment.*

## 🚢 Docker Deployment

### Build the Image

```bash
# Build production image
docker build -f deploy/Dockerfile -t mcp-gdrive:latest .

# Or build specific stage
docker build -f deploy/Dockerfile --target production -t mcp-gdrive:prod .
```

### Run with Docker

```bash
# Create a volume for persistent credentials
docker volume create mcp-gdrive-creds

# Run the container
docker run -d \
  --name mcp-gdrive \
  -e CLIENT_ID="your-client-id" \
  -e CLIENT_SECRET="your-client-secret" \
  -e GDRIVE_CREDS_DIR="/app/credentials" \
  -v mcp-gdrive-creds:/app/credentials \
  -v $(pwd)/local-creds/gcp-oauth.keys.json:/app/credentials/gcp-oauth.keys.json:ro \
  -v $(pwd)/local-creds/.gdrive-server-credentials.json:/app/credentials/.gdrive-server-credentials.json \
  mcp-gdrive:latest
```

### Docker Compose

```yaml
# docker-compose.yml
version: '3.8'
services:
  mcp-gdrive:
    build:
      context: .
      dockerfile: deploy/Dockerfile
      target: production
    environment:
      - CLIENT_ID=${CLIENT_ID}
      - CLIENT_SECRET=${CLIENT_SECRET}
      - GDRIVE_CREDS_DIR=/app/credentials
      - NODE_ENV=production
    volumes:
      - mcp-gdrive-creds:/app/credentials
      - ./local-creds/gcp-oauth.keys.json:/app/credentials/gcp-oauth.keys.json:ro
      - ./local-creds/.gdrive-server-credentials.json:/app/credentials/.gdrive-server-credentials.json
    restart: unless-stopped

volumes:
  mcp-gdrive-creds:
```

## ☸️ Kubernetes/Helm Deployment

### Setup Secrets and ConfigMaps

1. **Create OAuth secret**:
   ```bash
   kubectl create secret generic mcp-gdrive-oauth \
     --from-literal=CLIENT_ID="your-client-id" \
     --from-literal=CLIENT_SECRET="your-client-secret"
   ```

2. **Create OAuth keys ConfigMap**:
   ```bash
   kubectl create configmap mcp-gdrive-oauth-keys \
     --from-file=gcp-oauth.keys.json=./local-creds/gcp-oauth.keys.json
   ```

3. **Create pre-authenticated tokens secret** (optional but recommended):
   ```bash
   kubectl create secret generic mcp-gdrive-tokens \
     --from-file=.gdrive-server-credentials.json=./local-creds/.gdrive-server-credentials.json
   ```

### Deploy with Helm

```bash
# Add to your values.yaml or use --set flags
helm install mcp-gdrive ./deploy/chart \
  --set image.tag="latest" \
  --set oauth.enabled=true \
  --set persistence.enabled=true \
  --set persistence.storageClass="standard" \
  --namespace mcp-gdrive \
  --create-namespace
```

### Example Custom Values

```yaml
# my-values.yaml
image:
  repository: ghcr.io/isaacphi/mcp-gdrive
  tag: "v0.2.0"

oauth:
  enabled: true
  secretName: "mcp-gdrive-oauth"
  keysConfigMap: "mcp-gdrive-oauth-keys"

persistence:
  enabled: true
  storageClass: "fast-ssd"
  size: 1Gi

resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 512Mi

ingress:
  enabled: true
  className: "nginx"
  hosts:
    - host: mcp-gdrive.example.com
      paths:
        - path: /
          pathType: Prefix
```

```bash
helm install mcp-gdrive ./deploy/chart -f my-values.yaml
```

## 🔧 Troubleshooting

### Authentication Issues

1. **Check credentials are mounted correctly**:
   ```bash
   kubectl exec -it deployment/mcp-gdrive -- ls -la /app/credentials/
   ```

2. **Verify OAuth secrets**:
   ```bash
   kubectl get secret mcp-gdrive-oauth -o yaml
   ```

3. **Check logs for auth errors**:
   ```bash
   kubectl logs deployment/mcp-gdrive
   ```

### Storage Issues

1. **Check PVC status**:
   ```bash
   kubectl get pvc
   ```

2. **Verify volume mounts**:
   ```bash
   kubectl describe pod <pod-name>
   ```

### Container Issues

1. **Test image locally**:
   ```bash
   docker run --rm -it mcp-gdrive:latest /bin/bash
   ```

2. **Check build logs**:
   ```bash
   docker build -f deploy/Dockerfile . --no-cache
   ```

## 🔄 Updates and Maintenance

### Update Deployment

```bash
# Pull new image
helm upgrade mcp-gdrive ./deploy/chart \
  --set image.tag="v0.3.0" \
  --reuse-values

# Or update values file and upgrade
helm upgrade mcp-gdrive ./deploy/chart -f my-values.yaml
```

### Token Refresh

The application automatically refreshes OAuth tokens. Persistent storage ensures tokens survive container restarts.

### Backup Credentials

```bash
# Backup the persistent volume
kubectl get pvc mcp-gdrive-credentials -o yaml > pvc-backup.yaml

# Or copy credentials
kubectl cp mcp-gdrive-pod:/app/credentials ./credentials-backup
```

## 🚀 CI/CD Integration

The GitHub Actions workflow automatically builds and pushes container images:

- **Feature branches**: `feature-branch-name-abc1234`
- **Main branch**: `main-abc1234` (staging-ready)
- **Deployment branch**: `latest` + `deployment-abc1234` (production)

Use these tags in your Helm values or deployment manifests.

## ⚠️ Security Considerations

1. **OAuth secrets**: Store CLIENT_ID and CLIENT_SECRET securely
2. **Token storage**: Use encrypted persistent volumes in production
3. **Network policies**: Restrict ingress/egress as needed
4. **RBAC**: Apply appropriate Kubernetes RBAC policies
5. **Image scanning**: Scan container images for vulnerabilities
6. **Resource limits**: Set appropriate CPU/memory limits

## 📚 Next Steps

1. Implement health check endpoints for better monitoring
2. Add service account authentication option
3. Set up monitoring and alerting
4. Configure backup strategies for credentials
5. Implement secret rotation procedures 