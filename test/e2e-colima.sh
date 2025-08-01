#!/bin/bash

# End-to-End Test Script for MCP Google Drive with Colima Kubernetes
# This script tests the complete deployment workflow using Colima's K8s feature

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
NAMESPACE="mcp-gdrive-test"
RELEASE_NAME="mcp-gdrive-test"
IMAGE_NAME="mcp-gdrive"
IMAGE_TAG="e2e-test"
TEST_TIMEOUT="300s"

# Log functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_step() {
    echo -e "\n${BLUE}==== $1 ====${NC}\n"
}

# Cleanup function
cleanup() {
    log_step "Cleaning up test resources"
    
    # Delete Helm release
    if helm list -n "$NAMESPACE" | grep -q "$RELEASE_NAME"; then
        log_info "Uninstalling Helm release: $RELEASE_NAME"
        helm uninstall "$RELEASE_NAME" -n "$NAMESPACE" || true
    fi
    
    # Delete namespace
    if kubectl get namespace "$NAMESPACE" >/dev/null 2>&1; then
        log_info "Deleting namespace: $NAMESPACE"
        kubectl delete namespace "$NAMESPACE" --ignore-not-found=true || true
    fi
    
    # Remove Docker image
    if docker images | grep -q "$IMAGE_NAME:$IMAGE_TAG"; then
        log_info "Removing Docker image: $IMAGE_NAME:$IMAGE_TAG"
        docker rmi "$IMAGE_NAME:$IMAGE_TAG" || true
    fi
    
    log_success "Cleanup completed"
}

# Trap cleanup on exit
trap cleanup EXIT

# Load environment variables from .env file if it exists
load_env() {
    if [[ -f ".env" ]]; then
        log_info "Loading environment variables from .env file"
        set -a  # automatically export all variables
        source .env
        set +a  # stop automatically exporting
    fi
}

# Check prerequisites
check_prerequisites() {
    log_step "Checking prerequisites"
    
    # Load .env file first
    load_env
    
    # Check if colima is installed and running
    if ! command -v colima &> /dev/null; then
        log_error "Colima is not installed. Please install with: brew install colima"
        exit 1
    fi
    
    # Check if colima is running with kubernetes
    if ! colima status 2>&1 | grep -q "kubernetes: enabled"; then
        log_error "Colima is not running with Kubernetes enabled"
        log_info "Start Colima with Kubernetes: colima start --kubernetes"
        exit 1
    fi
    
    # Check if kubectl is available and connected
    if ! kubectl cluster-info &>/dev/null; then
        log_error "kubectl is not connected to a cluster"
        log_info "Make sure Colima is running: colima status"
        exit 1
    fi
    
    # Check if helm is installed
    if ! command -v helm &> /dev/null; then
        log_error "Helm is not installed. Please install with: brew install helm"
        exit 1
    fi
    
    # Check if Docker is available
    if ! docker info &>/dev/null; then
        log_error "Docker is not available. Make sure Colima is running."
        exit 1
    fi
    
    # Check for required environment variables
    if [[ -z "${CLIENT_ID:-}" ]] || [[ -z "${CLIENT_SECRET:-}" ]]; then
        log_error "Required environment variables not set:"
        log_info ""
        log_info "Option 1: Create a .env file:"
        log_info "  cp .env.example .env"
        log_info "  # Edit .env with your OAuth credentials"
        log_info ""
        log_info "Option 2: Export environment variables:"
        log_info "  export CLIENT_ID=\"your-google-oauth-client-id\""
        log_info "  export CLIENT_SECRET=\"your-google-oauth-client-secret\""
        exit 1
    fi
    
    # Check for OAuth keys file
    if [[ ! -f "container-creds/gcp-oauth.keys.json" ]]; then
        log_error "OAuth keys file not found: container-creds/gcp-oauth.keys.json"
        log_info "Run 'npm run setup-auth' first or copy your OAuth keys file"
        exit 1
    fi
    
    log_success "All prerequisites met"
}

# Setup Colima environment
setup_colima() {
    log_step "Setting up Colima environment"
    
    # Get cluster info
    log_info "Cluster information:"
    kubectl cluster-info
    
    # Show nodes
    log_info "Available nodes:"
    kubectl get nodes
    
    log_success "Colima environment ready"
}

# Build Docker image
build_image() {
    log_step "Building Docker image"
    
    log_info "Building image: $IMAGE_NAME:$IMAGE_TAG"
    
    # Build with explicit error handling
    if docker build -f deploy/Dockerfile -t "$IMAGE_NAME:$IMAGE_TAG" .; then
        log_info "Docker build command completed"
    else
        log_error "Docker build command failed"
        exit 1
    fi
    
    # Give Docker a moment to update the image list
    sleep 2
    
    # Verify image was built with detailed debugging
    log_info "Verifying image exists..."
    if docker images | grep "$IMAGE_NAME" | grep -q "$IMAGE_TAG"; then
        log_success "Docker image built successfully"
        log_info "Image details:"
        docker images | grep "$IMAGE_NAME"
    else
        log_error "Failed to build Docker image - image not found in docker images list"
        log_info "Available images:"
        docker images | head -5
        exit 1
    fi
}

# Create namespace and secrets
setup_kubernetes_resources() {
    log_step "Setting up Kubernetes resources"
    
    # Create namespace
    log_info "Creating namespace: $NAMESPACE"
    kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
    
    # Create OAuth secret
    log_info "Creating OAuth secret"
    kubectl create secret generic mcp-gdrive-oauth \
        --from-literal=CLIENT_ID="$CLIENT_ID" \
        --from-literal=CLIENT_SECRET="$CLIENT_SECRET" \
        --namespace="$NAMESPACE" \
        --dry-run=client -o yaml | kubectl apply -f -
    
    # Create OAuth keys ConfigMap
    log_info "Creating OAuth keys ConfigMap"
    kubectl create configmap mcp-gdrive-oauth-keys \
        --from-file=gcp-oauth.keys.json=container-creds/gcp-oauth.keys.json \
        --namespace="$NAMESPACE" \
        --dry-run=client -o yaml | kubectl apply -f -
    
    # Create pre-authenticated tokens secret if available
    if [[ -f "container-creds/.gdrive-server-credentials.json" ]]; then
        log_info "Creating pre-authenticated tokens secret"
        kubectl create secret generic mcp-gdrive-tokens \
            --from-file=.gdrive-server-credentials.json=container-creds/.gdrive-server-credentials.json \
            --namespace="$NAMESPACE" \
            --dry-run=client -o yaml | kubectl apply -f -
    else
        log_warning "No pre-authenticated tokens found. First deployment will require manual authentication."
    fi
    
    # Verify resources
    log_info "Verifying created resources:"
    kubectl get secrets,configmaps -n "$NAMESPACE"
    
    log_success "Kubernetes resources created"
}

# Deploy with Helm
deploy_with_helm() {
    log_step "Deploying with Helm"
    
    # Create custom values for testing
    cat > "/tmp/test-values.yaml" <<EOF
image:
  repository: $IMAGE_NAME
  tag: $IMAGE_TAG
  pullPolicy: Never  # Use local image, don't pull

oauth:
  enabled: true
  secretName: "mcp-gdrive-oauth"
  keysConfigMap: "mcp-gdrive-oauth-keys"

persistence:
  enabled: true
  storageClass: ""  # Use default storage class
  size: 100Mi  # Minimal size for testing

resources:
  requests:
    cpu: 50m
    memory: 64Mi
  limits:
    cpu: 200m
    memory: 256Mi

# Disable health checks for initial testing
healthCheck:
  enabled: false
readinessProbe:
  enabled: false
EOF
    
    log_info "Installing Helm chart: $RELEASE_NAME"
    helm install "$RELEASE_NAME" ./deploy/chart \
        --namespace "$NAMESPACE" \
        --values "/tmp/test-values.yaml" \
        --timeout "$TEST_TIMEOUT" \
        --wait
    
    log_success "Helm deployment completed"
}

# Validate deployment
validate_deployment() {
    log_step "Validating deployment"
    
    # Check pod status
    log_info "Checking pod status:"
    kubectl get pods -n "$NAMESPACE" -o wide
    
    # Wait for pod to be ready
    log_info "Waiting for pod to be ready..."
    kubectl wait --for=condition=Ready pod -l app.kubernetes.io/name=mcp-gdrive \
        --namespace="$NAMESPACE" --timeout="$TEST_TIMEOUT"
    
    # Check services
    log_info "Checking services:"
    kubectl get services -n "$NAMESPACE"
    
    # Check persistent volumes
    log_info "Checking persistent volume claims:"
    kubectl get pvc -n "$NAMESPACE"
    
    # Get pod logs
    log_info "Recent pod logs:"
    POD_NAME=$(kubectl get pods -n "$NAMESPACE" -l app.kubernetes.io/name=mcp-gdrive -o jsonpath='{.items[0].metadata.name}')
    kubectl logs "$POD_NAME" -n "$NAMESPACE" --tail=20
    
    # Check if credentials directory is mounted
    log_info "Checking credentials directory in pod:"
    kubectl exec "$POD_NAME" -n "$NAMESPACE" -- ls -la /app/credentials/ || true
    
    # Test that the main process is running
    log_info "Checking if main process is running:"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- pgrep -f "node.*index.js" >/dev/null 2>&1; then
        log_success "Main process is running"
    else
        log_warning "Main process not detected (this might be expected during startup)"
    fi
    
    log_success "Deployment validation completed"
}

# Run integration tests
run_integration_tests() {
    log_step "Running integration tests"
    
    POD_NAME=$(kubectl get pods -n "$NAMESPACE" -l app.kubernetes.io/name=mcp-gdrive -o jsonpath='{.items[0].metadata.name}')
    
    # Test 1: Check if Node.js application starts
    log_info "Test 1: Checking Node.js application startup"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- node --version >/dev/null 2>&1; then
        log_success "✓ Node.js is available"
    else
        log_error "✗ Node.js not available"
        return 1
    fi
    
    # Test 2: Check if required files exist
    log_info "Test 2: Checking required files"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- test -f /app/dist/index.js; then
        log_success "✓ Main application file exists"
    else
        log_error "✗ Main application file missing"
        return 1
    fi
    
    # Test 3: Check if OAuth keys are mounted
    log_info "Test 3: Checking OAuth keys mount"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- test -f /app/credentials/gcp-oauth.keys.json; then
        log_success "✓ OAuth keys file is mounted"
    else
        log_error "✗ OAuth keys file not mounted"
        return 1
    fi
    
    # Test 4: Check environment variables
    log_info "Test 4: Checking environment variables"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- printenv CLIENT_ID >/dev/null 2>&1; then
        log_success "✓ CLIENT_ID environment variable is set"
    else
        log_error "✗ CLIENT_ID environment variable missing"
        return 1
    fi
    
    # Test 5: Check if credentials directory is writable
    log_info "Test 5: Checking credentials directory permissions"
    if kubectl exec "$POD_NAME" -n "$NAMESPACE" -- touch /app/credentials/test-write >/dev/null 2>&1; then
        kubectl exec "$POD_NAME" -n "$NAMESPACE" -- rm -f /app/credentials/test-write
        log_success "✓ Credentials directory is writable"
    else
        log_error "✗ Credentials directory is not writable"
        return 1
    fi
    
    log_success "All integration tests passed"
}

# Generate test report
generate_report() {
    log_step "Generating test report"
    
    REPORT_FILE="/tmp/mcp-gdrive-e2e-report.txt"
    
    cat > "$REPORT_FILE" <<EOF
MCP Google Drive - End-to-End Test Report
=========================================

Test Environment:
- Namespace: $NAMESPACE
- Image: $IMAGE_NAME:$IMAGE_TAG
- Cluster: $(kubectl config current-context)
- Test Date: $(date)

Resources Created:
EOF
    
    echo "" >> "$REPORT_FILE"
    echo "Pods:" >> "$REPORT_FILE"
    kubectl get pods -n "$NAMESPACE" -o wide >> "$REPORT_FILE" 2>/dev/null || echo "No pods found" >> "$REPORT_FILE"
    
    echo "" >> "$REPORT_FILE"
    echo "Services:" >> "$REPORT_FILE"
    kubectl get services -n "$NAMESPACE" >> "$REPORT_FILE" 2>/dev/null || echo "No services found" >> "$REPORT_FILE"
    
    echo "" >> "$REPORT_FILE"
    echo "PVCs:" >> "$REPORT_FILE"
    kubectl get pvc -n "$NAMESPACE" >> "$REPORT_FILE" 2>/dev/null || echo "No PVCs found" >> "$REPORT_FILE"
    
    echo "" >> "$REPORT_FILE"
    echo "Secrets:" >> "$REPORT_FILE"
    kubectl get secrets -n "$NAMESPACE" >> "$REPORT_FILE" 2>/dev/null || echo "No secrets found" >> "$REPORT_FILE"
    
    echo "" >> "$REPORT_FILE"
    echo "ConfigMaps:" >> "$REPORT_FILE"
    kubectl get configmaps -n "$NAMESPACE" >> "$REPORT_FILE" 2>/dev/null || echo "No configmaps found" >> "$REPORT_FILE"
    
    log_info "Test report saved to: $REPORT_FILE"
    log_info "Report contents:"
    cat "$REPORT_FILE"
}

# Main execution
main() {
    log_step "Starting MCP Google Drive End-to-End Test with Colima"
    
    check_prerequisites
    setup_colima
    build_image
    setup_kubernetes_resources
    deploy_with_helm
    validate_deployment
    run_integration_tests
    generate_report
    
    log_step "End-to-End Test Completed Successfully! 🎉"
    log_success "All tests passed. The MCP Google Drive server is successfully deployed on Colima Kubernetes."
    
    echo ""
    log_info "Useful commands for further testing:"
    echo "  kubectl get all -n $NAMESPACE"
    echo "  kubectl logs -f deployment/mcp-gdrive-test -n $NAMESPACE"
    echo "  kubectl exec -it deployment/mcp-gdrive-test -n $NAMESPACE -- /bin/bash"
    echo ""
    log_warning "Remember: The test resources will be cleaned up when this script exits."
}

# Run main function
main "$@" 