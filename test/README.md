# MCP Google Drive - Testing with Colima

This directory contains end-to-end testing scripts for the MCP Google Drive server using Colima's Kubernetes feature.

## 🎯 Overview

The test suite validates the complete deployment workflow:
- Docker image building
- Kubernetes resource creation
- Helm chart deployment
- Authentication setup
- Integration testing

## 📋 Prerequisites

### System Requirements
- **macOS** (Colima works best on macOS)
- **8GB+ RAM** (4GB allocated to Colima)
- **20GB+ free disk space**
- **Homebrew** installed

### Required Tools
- `colima` - Container runtime with Kubernetes
- `docker` - Docker CLI
- `kubectl` - Kubernetes CLI
- `helm` - Helm package manager

### Google Cloud Setup
1. Create a Google Cloud project
2. Enable Google Drive API and Google Sheets API
3. Configure OAuth consent screen
4. Create OAuth 2.0 Client ID (Desktop Application)
5. Download the `gcp-oauth.keys.json` file

## 🚀 Quick Start

### 1. Setup Colima

Run the setup script to install dependencies and configure Colima:

```bash
# Make scripts executable
chmod +x test/*.sh

# Setup Colima with Kubernetes
./test/setup-colima.sh
```

This will:
- Install missing dependencies via Homebrew
- Start Colima with Kubernetes enabled (2 CPU, 4GB RAM, 60GB disk)
- Verify the setup

### 2. Prepare Authentication

```bash
# Option 1: Use .env file (recommended)
cp .env.example .env
# Edit .env with your actual OAuth credentials

# Option 2: Use environment variables
export CLIENT_ID="your-google-oauth-client-id"
export CLIENT_SECRET="your-google-oauth-client-secret"

# Copy OAuth keys file
mkdir -p container-creds
cp /path/to/your/gcp-oauth.keys.json container-creds/

# Run authentication setup (optional but recommended)
npm run setup-auth
```

### 3. Run End-to-End Test

```bash
# Run the complete test suite
./test/e2e-colima.sh
```

## 📊 What the Test Does

### Phase 1: Prerequisites Check
- ✅ Verifies Colima is running with Kubernetes
- ✅ Checks all required tools are installed
- ✅ Validates environment variables are set
- ✅ Confirms OAuth files are present

### Phase 2: Environment Setup
- 🏗️ Displays cluster information
- 🏗️ Shows available nodes
- 🏗️ Builds Docker image locally

### Phase 3: Kubernetes Resources
- 🔧 Creates test namespace
- 🔧 Creates OAuth secrets and ConfigMaps
- 🔧 Sets up persistent volume claims

### Phase 4: Helm Deployment
- 📦 Generates test-specific values
- 📦 Installs Helm chart
- 📦 Waits for deployment to be ready

### Phase 5: Validation
- ✅ Checks pod status and logs
- ✅ Verifies volume mounts
- ✅ Tests service connectivity
- ✅ Validates environment configuration

### Phase 6: Integration Tests
- 🧪 Tests Node.js runtime
- 🧪 Validates file permissions
- 🧪 Checks OAuth key mounting
- 🧪 Verifies environment variables
- 🧪 Tests credential directory access

### Phase 7: Cleanup
- 🧹 Removes Helm release
- 🧹 Deletes test namespace
- 🧹 Cleans up Docker images
- 🧹 Generates test report

## ⚙️ Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `CLIENT_ID` | Google OAuth Client ID | Yes |
| `CLIENT_SECRET` | Google OAuth Client Secret | Yes |
| `COLIMA_CPU` | CPU cores for Colima (default: 2) | No |
| `COLIMA_MEMORY` | Memory in GB for Colima (default: 4) | No |
| `COLIMA_DISK` | Disk in GB for Colima (default: 60) | No |

### Custom Configuration

```bash
# Custom Colima resources
export COLIMA_CPU=4
export COLIMA_MEMORY=8
export COLIMA_DISK=100

# Re-run setup
./test/setup-colima.sh
```

## 🔍 Debugging

### Common Issues

#### 1. Colima Not Starting
```bash
# Check Colima status
colima status

# Restart Colima
colima stop
colima start --kubernetes
```

#### 2. Kubernetes Connection Issues
```bash
# Check kubectl context
kubectl config current-context

# Should show: colima
```

#### 3. Image Build Failures
```bash
# Check Docker daemon
docker info

# Rebuild with verbose output
docker build -f deploy/Dockerfile -t mcp-gdrive:debug . --progress=plain
```

#### 4. Authentication Errors
```bash
# Verify OAuth files
ls -la container-creds/

# Re-run auth setup
npm run setup-auth
```

### Troubleshooting Commands

```bash
# View test resources
kubectl get all -n mcp-gdrive-test

# Check pod logs
kubectl logs -f deployment/mcp-gdrive-test -n mcp-gdrive-test

# Execute into pod
kubectl exec -it deployment/mcp-gdrive-test -n mcp-gdrive-test -- /bin/bash

# Check persistent volumes
kubectl get pv,pvc -n mcp-gdrive-test

# View Helm releases
helm list -n mcp-gdrive-test
```

## 🧪 Advanced Testing

### Manual Testing

You can run individual components for debugging:

```bash
# Build image only
docker build -f deploy/Dockerfile -t mcp-gdrive:manual .

# Create namespace manually
kubectl create namespace manual-test

# Install Helm chart manually
helm install manual-test ./deploy/chart \
  --namespace manual-test \
  --set image.repository=mcp-gdrive \
  --set image.tag=manual \
  --set image.pullPolicy=Never
```

### Custom Test Values

Create your own test values file:

```yaml
# custom-test-values.yaml
image:
  repository: mcp-gdrive
  tag: custom
  pullPolicy: Never

resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 1000m
    memory: 1Gi

persistence:
  enabled: true
  size: 500Mi
```

```bash
# Use custom values
helm install custom-test ./deploy/chart \
  --namespace custom-test \
  --create-namespace \
  -f custom-test-values.yaml
```

## 📈 Performance Testing

The test includes basic performance validation:

- Container startup time
- Resource utilization
- Volume mount performance
- Authentication flow timing

View detailed metrics:

```bash
# Pod resource usage
kubectl top pod -n mcp-gdrive-test

# Node resource usage
kubectl top node
```

## 🧹 Cleanup

### Automatic Cleanup
The test script automatically cleans up resources when it exits.

### Manual Cleanup
```bash
# Remove all test resources
kubectl delete namespace mcp-gdrive-test

# Clean up Docker images
docker image prune -f

# Stop Colima (optional)
colima stop
```

### Complete Reset
```bash
# Delete Colima VM entirely
colima delete

# Re-run setup
./test/setup-colima.sh
```

## 📝 Test Reports

Test results are saved to `/tmp/mcp-gdrive-e2e-report.txt` and include:
- Environment details
- Resource summaries
- Test outcomes
- Troubleshooting information

## 🤝 Contributing

To add new tests:

1. Add test functions to `test/e2e-colima.sh`
2. Follow the existing pattern with proper logging
3. Update this documentation
4. Test with clean Colima environment

## 📚 References

- [Colima Documentation](https://github.com/abiosoft/colima)
- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [Helm Documentation](https://helm.sh/docs/)
- [MCP Google Drive Documentation](../README.md) 