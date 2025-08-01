# Quick Setup Guide

## 🚀 5-Minute Setup

### 1. Clone and Install
```bash
git clone <your-repo>
cd mcp-gdrive
npm install
```

### 2. Setup Environment Variables
```bash
# Copy the example environment file
cp .env.example .env

# Edit .env with your actual values:
# CLIENT_ID=your-actual-google-oauth-client-id
# CLIENT_SECRET=your-actual-google-oauth-client-secret
```

### 3. Get Google OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable Google Drive API and Google Sheets API
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client ID"
5. Choose "Desktop Application"
6. Download the JSON file as `gcp-oauth.keys.json`

### 4. Choose Your Deployment Method

#### 📱 Local Development
```bash
npm run build
node ./dist/index.js
```

#### 🐳 Docker
```bash
# Setup authentication first
npm run setup-auth

# Build and run
docker-compose up
```

#### ☸️ Kubernetes
```bash
# Setup authentication
npm run setup-auth

# Deploy with Helm
source .env
kubectl create secret generic mcp-gdrive-oauth \
  --from-literal=CLIENT_ID="$CLIENT_ID" \
  --from-literal=CLIENT_SECRET="$CLIENT_SECRET"

kubectl create configmap mcp-gdrive-oauth-keys \
  --from-file=gcp-oauth.keys.json=container-creds/gcp-oauth.keys.json

helm install mcp-gdrive ./deploy/chart
```

#### 🧪 Test Everything (Colima)
```bash
./test/setup-colima.sh
./test/e2e-colima.sh
```

## ✅ Verification

After setup, you should be able to:
- Search Google Drive files
- Read file contents
- Read/update Google Sheets
- List your Drive contents

## 🆘 Troubleshooting

- **Missing .env file**: Copy `.env.example` to `.env` and edit it
- **OAuth errors**: Check your CLIENT_ID and CLIENT_SECRET in `.env`
- **Permission errors**: Ensure your Google OAuth app has the right scopes
- **Container issues**: Run `npm run setup-auth` before container deployment

## 📚 More Information

- [Full README](../README.md) - Complete documentation
- [Container Deployment](DEPLOYMENT.md) - Docker/Kubernetes details  
- [Testing Guide](../test/README.md) - Colima testing setup 