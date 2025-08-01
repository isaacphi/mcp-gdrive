# MCP Google Drive - Quick Usage Guide

## 🚀 Quick Start Options

### Option 1: Local Development (Original)
```bash
npm install
npm run build
cp .env.example .env  # Edit with your OAuth credentials
node ./dist/index.js
```

### Option 2: Docker Container
```bash
# Setup authentication
cp .env.example .env  # Edit with your OAuth credentials
npm run setup-auth

# Build and run
docker build -f deploy/Dockerfile -t mcp-gdrive .
docker run -v ./container-creds:/app/credentials mcp-gdrive
```

### Option 3: Kubernetes with Helm
```bash
# Setup authentication
cp .env.example .env  # Edit with your OAuth credentials

# Create secrets from .env
source .env
kubectl create secret generic mcp-gdrive-oauth \
  --from-literal=CLIENT_ID="$CLIENT_ID" \
  --from-literal=CLIENT_SECRET="$CLIENT_SECRET"

# Deploy
helm install mcp-gdrive ./deploy/chart
```

### Option 4: Local Kubernetes Testing (Colima)
```bash
# One-time setup
./test/setup-colima.sh

# Setup authentication and run test
cp .env.example .env  # Edit with your OAuth credentials
./test/e2e-colima.sh
```

## 📚 Documentation Links

- **[Container Deployment Guide](deploy/DEPLOYMENT.md)** - Complete Docker/K8s deployment
- **[Testing Guide](test/README.md)** - Colima end-to-end testing
- **[Main README](README.md)** - Project overview and setup
- **[Helm Chart](deploy/chart/)** - Kubernetes deployment templates

## 🔧 Prerequisites Summary

| Component | Local Dev | Container | Kubernetes | Testing |
|-----------|-----------|-----------|------------|---------|
| Node.js 18+ | ✅ | ❌ | ❌ | ✅ |
| Google OAuth Setup | ✅ | ✅ | ✅ | ✅ |
| Docker | ❌ | ✅ | ✅ | ✅ |
| Kubernetes | ❌ | ❌ | ✅ | ✅ |
| Helm | ❌ | ❌ | ✅ | ✅ |
| Colima | ❌ | ❌ | ❌ | ✅ |

## 🎯 Choose Your Path

- **Just want to try it?** → Use Local Development
- **Need to deploy somewhere?** → Use Container Deployment  
- **Production deployment?** → Use Kubernetes with Helm
- **Want to test everything?** → Use Colima Testing

## 🆘 Need Help?

1. Check the specific documentation for your chosen option
2. Look at the troubleshooting sections in each guide
3. Review the GitHub Actions workflows for CI/CD examples
4. Check the issues page for known problems and solutions 