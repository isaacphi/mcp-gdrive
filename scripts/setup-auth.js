#!/usr/bin/env node

/**
 * Authentication Setup Script for Container Deployment
 * 
 * This script helps set up OAuth credentials for container deployment
 * by running the authentication flow locally and generating the required
 * credential files.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { getValidCredentials } from '../dist/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function setupAuth() {
  console.log('🔐 MCP Google Drive - Authentication Setup for Containers');
  console.log('====================================================');
  console.log('');

  // Load .env file if it exists
  try {
    const fs = await import('fs');
    const path = await import('path');
    const envPath = path.join(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      console.log('📄 Loading environment variables from .env file');
      const envContent = fs.readFileSync(envPath, 'utf8');
      envContent.split('\n').forEach(line => {
        const [key, ...valueParts] = line.split('=');
        if (key && valueParts.length > 0 && !key.startsWith('#') && key.trim()) {
          const value = valueParts.join('=').trim();
          if (value && !process.env[key.trim()]) {
            process.env[key.trim()] = value;
          }
        }
      });
    }
  } catch (error) {
    // Ignore errors loading .env file
  }

  // Check environment variables
  const clientId = process.env.CLIENT_ID;
  const clientSecret = process.env.CLIENT_SECRET;
  let credsDir = process.env.GDRIVE_CREDS_DIR;

  if (!clientId || !clientSecret) {
    console.error('❌ Error: CLIENT_ID and CLIENT_SECRET environment variables are required');
    console.log('');
    console.log('Option 1: Create a .env file in the project root:');
    console.log('cp .env.example .env');
    console.log('# Edit .env with your actual OAuth credentials');
    console.log('');
    console.log('Option 2: Set them in your environment:');
    console.log('export CLIENT_ID="your-google-oauth-client-id"');
    console.log('export CLIENT_SECRET="your-google-oauth-client-secret"');
    console.log('');
    process.exit(1);
  }

  // Set default credentials directory if not specified
  if (!credsDir) {
    credsDir = path.join(__dirname, '../container-creds');
    process.env.GDRIVE_CREDS_DIR = credsDir;
    console.log(`📁 Using default credentials directory: ${credsDir}`);
  } else {
    console.log(`📁 Using credentials directory: ${credsDir}`);
  }

  // Ensure credentials directory exists
  if (!fs.existsSync(credsDir)) {
    fs.mkdirSync(credsDir, { recursive: true });
    console.log('✅ Created credentials directory');
  }

  // Check for OAuth keys file
  const keysPath = path.join(credsDir, 'gcp-oauth.keys.json');
  if (!fs.existsSync(keysPath)) {
    console.log('');
    console.error('❌ Error: gcp-oauth.keys.json not found');
    console.log(`Expected location: ${keysPath}`);
    console.log('');
    console.log('Please copy your Google OAuth keys file to this location:');
    console.log(`cp gcp-oauth.keys.json ${keysPath}`);
    console.log('');
    console.log('You can download this file from:');
    console.log('https://console.cloud.google.com/apis/credentials');
    console.log('');
    process.exit(1);
  }

  console.log('✅ Found OAuth keys file');
  console.log('');

  try {
    console.log('🚀 Starting OAuth authentication flow...');
    console.log('🌐 Your browser will open to authenticate with Google');
    console.log('');

    // Force authentication to get fresh tokens
    const auth = await getValidCredentials(true);

    if (auth) {
      console.log('✅ Authentication successful!');
      console.log('');

      // Check what files were created
      const credentialsFile = path.join(credsDir, '.gdrive-server-credentials.json');
      if (fs.existsSync(credentialsFile)) {
        console.log('📄 Generated files:');
        console.log(`   - ${keysPath}`);
        console.log(`   - ${credentialsFile}`);
        console.log('');

        console.log('🐳 Container Deployment Ready!');
        console.log('');
        console.log('You can now use these files for container deployment:');
        console.log('');
        console.log('1. For Docker:');
        console.log(`   docker run -v ${credsDir}:/app/credentials mcp-gdrive`);
        console.log('');
        console.log('2. For Kubernetes:');
        console.log(`   kubectl create configmap mcp-gdrive-oauth-keys --from-file=gcp-oauth.keys.json=${keysPath}`);
        console.log(`   kubectl create secret generic mcp-gdrive-tokens --from-file=.gdrive-server-credentials.json=${credentialsFile}`);
        console.log('');
        console.log('3. Or copy to your deployment location:');
        console.log(`   cp ${credsDir}/* /path/to/your/deployment/credentials/`);
        console.log('');

        console.log('⚠️  Security Note:');
        console.log('   Keep these credential files secure and do not commit them to version control!');
        console.log('');

      } else {
        console.log('⚠️  Warning: Credentials file not found after authentication');
        console.log('   Authentication may not have completed successfully');
      }

    } else {
      console.error('❌ Authentication failed');
      process.exit(1);
    }

  } catch (error) {
    console.error('❌ Error during authentication:', error.message);
    console.log('');
    console.log('Troubleshooting:');
    console.log('1. Ensure your OAuth client is configured for "Desktop Application"');
    console.log('2. Check that the redirect URI includes localhost');
    console.log('3. Verify that the Google Drive and Sheets APIs are enabled');
    console.log('4. Make sure your OAuth consent screen is configured');
    console.log('');
    process.exit(1);
  }
}

// Run the setup
setupAuth().catch(console.error); 