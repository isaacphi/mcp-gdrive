# Multi-stage Dockerfile for Node.js MCP Google Drive server
# Based on acrolinx-github-python-demo pipeline patterns

# Build stage - Install dependencies and compile TypeScript
FROM node:18-slim as builder

# Set working directory
WORKDIR /app

# Copy package files first for better caching
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies (including dev dependencies for TypeScript compilation)
RUN npm ci --ignore-scripts

# Copy source code
COPY . .

# Build TypeScript to JavaScript
RUN npm run build

# Production stage - Minimal runtime image
FROM node:18-slim as production

# Set working directory
WORKDIR /app

# Create non-root user for security (or use existing node user)
RUN useradd --create-home --shell /bin/bash app || echo "User already exists, using existing user"

# Create directories for app and credentials
RUN mkdir -p /app/dist /app/credentials && \
    chown -R app:app /app

# Copy package files and install only production dependencies
COPY package*.json ./
RUN npm ci --only=production --ignore-scripts && \
    npm cache clean --force

# Copy compiled JavaScript from builder stage
COPY --from=builder --chown=app:app /app/dist ./dist

# Create volume mount point for OAuth credentials
VOLUME ["/app/credentials"]

# Switch to app user
USER app

# Set environment variables
ENV NODE_ENV=production
ENV GDRIVE_CREDS_DIR=/app/credentials

# Expose port (though MCP typically uses stdio, this could be for health checks)
EXPOSE 3000

# Health check - we'll need to adapt this since MCP uses stdio
# For now, just check if the process is running
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD pgrep -f "node.*index.js" || exit 1

# Default command
CMD ["node", "dist/index.js"]

# Development stage - For running in dev mode with source maps
FROM builder as development

# Install nodemon for development
RUN npm install -g nodemon

# Set environment for development
ENV NODE_ENV=development
ENV GDRIVE_CREDS_DIR=/app/credentials

# Create credentials directory
RUN mkdir -p /app/credentials

# Default command for development
CMD ["npm", "run", "watch"] 