#!/bin/bash

# Setup script for Colima with Kubernetes
# This script ensures Colima is properly configured for testing the MCP Google Drive server

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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

# Configuration
COLIMA_CPU="${COLIMA_CPU:-2}"
COLIMA_MEMORY="${COLIMA_MEMORY:-4}"
COLIMA_DISK="${COLIMA_DISK:-60}"

# Load environment variables from .env file if it exists
load_env() {
    if [[ -f ".env" ]]; then
        log_info "Loading environment variables from .env file"
        set -a  # automatically export all variables
        source .env
        set +a  # stop automatically exporting
    fi
}

check_dependencies() {
    log_step "Checking dependencies"
    
    # Load .env file first
    load_env
    
    # Check if Homebrew is installed (for macOS)
    if [[ "$OSTYPE" == "darwin"* ]] && ! command -v brew &> /dev/null; then
        log_error "Homebrew is not installed. Please install it first:"
        log_info "Visit: https://brew.sh/"
        exit 1
    fi
    
    # Check if colima is installed
    if ! command -v colima &> /dev/null; then
        log_warning "Colima is not installed. Installing..."
        if [[ "$OSTYPE" == "darwin"* ]]; then
            brew install colima
        else
            log_error "Please install Colima manually for your platform"
            log_info "Visit: https://github.com/abiosoft/colima"
            exit 1
        fi
    else
        log_success "Colima is installed"
    fi
    
    # Check if Docker CLI is installed
    if ! command -v docker &> /dev/null; then
        log_warning "Docker CLI is not installed. Installing..."
        if [[ "$OSTYPE" == "darwin"* ]]; then
            brew install docker
        else
            log_error "Please install Docker CLI manually for your platform"
            exit 1
        fi
    else
        log_success "Docker CLI is installed"
    fi
    
    # Check if kubectl is installed
    if ! command -v kubectl &> /dev/null; then
        log_warning "kubectl is not installed. Installing..."
        if [[ "$OSTYPE" == "darwin"* ]]; then
            brew install kubectl
        else
            log_error "Please install kubectl manually for your platform"
            log_info "Visit: https://kubernetes.io/docs/tasks/tools/"
            exit 1
        fi
    else
        log_success "kubectl is installed"
    fi
    
    # Check if helm is installed
    if ! command -v helm &> /dev/null; then
        log_warning "Helm is not installed. Installing..."
        if [[ "$OSTYPE" == "darwin"* ]]; then
            brew install helm
        else
            log_error "Please install Helm manually for your platform"
            log_info "Visit: https://helm.sh/docs/intro/install/"
            exit 1
        fi
    else
        log_success "Helm is installed"
    fi
}

setup_colima() {
    log_step "Setting up Colima"
    
    # Check if Colima is already running
    if colima status | grep -q "Running"; then
        log_info "Colima is already running"
        
        # Check if Kubernetes is enabled
        if colima status 2>&1 | grep -q "kubernetes: enabled"; then
            log_success "Colima is running with Kubernetes enabled"
            return 0
        else
            log_warning "Colima is running but Kubernetes is not enabled"
            log_info "Stopping Colima to restart with Kubernetes..."
            colima stop
        fi
    fi
    
    # Start Colima with Kubernetes
    log_info "Starting Colima with Kubernetes..."
    log_info "Configuration: CPU=$COLIMA_CPU, Memory=${COLIMA_MEMORY}GB, Disk=${COLIMA_DISK}GB"
    
    colima start \
        --kubernetes \
        --cpu "$COLIMA_CPU" \
        --memory "$COLIMA_MEMORY" \
        --disk "$COLIMA_DISK" \
        --runtime docker \
        --network-address
    
    # Wait a moment for everything to start
    log_info "Waiting for Colima to fully start..."
    sleep 10
    
    # Verify setup
    log_info "Verifying Colima setup..."
    colima status
    
    log_success "Colima is running with Kubernetes"
}

verify_kubernetes() {
    log_step "Verifying Kubernetes setup"
    
    # Check kubectl connectivity
    log_info "Testing kubectl connectivity..."
    if kubectl cluster-info &>/dev/null; then
        log_success "kubectl is connected to the cluster"
    else
        log_error "kubectl cannot connect to the cluster"
        log_info "Try running: kubectl config current-context"
        exit 1
    fi
    
    # Check nodes
    log_info "Checking cluster nodes:"
    kubectl get nodes
    
    # Check if we can create resources
    log_info "Testing resource creation..."
    kubectl create namespace colima-test --dry-run=client -o yaml >/dev/null
    log_success "Can create Kubernetes resources"
    
    # Test Helm
    log_info "Testing Helm..."
    helm version --short
    log_success "Helm is working"
}

show_usage_info() {
    log_step "Setup Complete! 🎉"
    
    echo ""
    log_success "Colima is now running with Kubernetes enabled"
    echo ""
    log_info "Useful Colima commands:"
    echo "  colima status          # Check status"
    echo "  colima stop            # Stop Colima"
    echo "  colima ssh             # SSH into VM"
    echo "  colima delete          # Delete VM (clean slate)"
    echo ""
    log_info "Kubernetes commands:"
    echo "  kubectl get nodes      # Check cluster nodes"
    echo "  kubectl get all        # Check all resources"
    echo "  kubectl config current-context  # Current context"
    echo ""
    log_info "Docker commands:"
    echo "  docker info            # Check Docker daemon"
    echo "  docker images          # List local images"
    echo ""
    log_info "To run the end-to-end test:"
    echo "  # Option 1: Create .env file"
    echo "  cp .env.example .env"
    echo "  # Edit .env with your OAuth credentials"
    echo "  ./test/e2e-colima.sh"
    echo ""
    echo "  # Option 2: Use environment variables"
    echo "  export CLIENT_ID=\"your-oauth-client-id\""
    echo "  export CLIENT_SECRET=\"your-oauth-client-secret\""
    echo "  ./test/e2e-colima.sh"
    echo ""
    log_warning "Remember: Colima uses resources on your machine. Stop it when not needed with 'colima stop'"
}

main() {
    log_step "Setting up Colima with Kubernetes for MCP Google Drive Testing"
    
    check_dependencies
    setup_colima
    verify_kubernetes
    show_usage_info
}

# Run main function
main "$@" 