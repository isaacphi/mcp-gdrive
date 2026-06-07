import { authenticate } from "@google-cloud/local-auth";
import { google } from "googleapis";
import fs from "fs";
import path from "path";
export const SCOPES = [
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/spreadsheets",
];
// Get credentials directory from environment variable or use default
const CREDS_DIR = process.env.GDRIVE_CREDS_DIR ||
    path.join(path.dirname(new URL(import.meta.url).pathname), "../../../");
// Ensure the credentials directory exists
function ensureCredsDirectory() {
    try {
        fs.mkdirSync(CREDS_DIR, { recursive: true });
        console.error(`Ensured credentials directory exists at: ${CREDS_DIR}`);
    }
    catch (error) {
        console.error(`Failed to create credentials directory: ${CREDS_DIR}`, error);
        throw error;
    }
}
const credentialsPath = path.join(CREDS_DIR, ".gdrive-server-credentials.json");
async function loadServiceAccountCredentials() {
    const keyFile = process.env.GDRIVE_SERVICE_ACCOUNT_KEYFILE ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!keyFile) {
        return null;
    }
    if (!fs.existsSync(keyFile)) {
        console.error("Configured service account key file does not exist:", keyFile);
        return null;
    }
    try {
        console.error("Loading Google Drive service account credentials from:", keyFile);
        const auth = new google.auth.GoogleAuth({
            keyFile,
            scopes: SCOPES,
        });
        return auth;
    }
    catch (error) {
        console.error("Failed to load service account credentials:", error);
        return null;
    }
}
async function authenticateWithTimeout(keyfilePath, SCOPES, timeoutMs = 30000) {
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Authentication timed out")), timeoutMs));
    const authPromise = authenticate({
        keyfilePath,
        scopes: SCOPES,
    });
    try {
        return await Promise.race([authPromise, timeoutPromise]);
    }
    catch (error) {
        console.error(error);
        return null;
    }
}
async function authenticateAndSaveCredentials() {
    if (process.env.GDRIVE_DISABLE_INTERACTIVE_AUTH === "1") {
        console.error("No usable credentials and interactive auth is disabled (GDRIVE_DISABLE_INTERACTIVE_AUTH=1).", "Provide a valid GDRIVE_SERVICE_ACCOUNT_KEYFILE or .gdrive-server-credentials.json. Exiting.");
        process.exit(1);
    }
    console.error("Launching auth flow…");
    console.error("Using credentials path:", credentialsPath);
    const keyfilePath = path.join(CREDS_DIR, "gcp-oauth.keys.json");
    console.error("Using keyfile path:", keyfilePath);
    const auth = await authenticateWithTimeout(keyfilePath, SCOPES);
    if (!auth) {
        console.error("Authentication did not complete");
        return null;
    }
    try {
        const credentials = auth.credentials;
        console.error("Received new credentials with scopes:", credentials.scope);
        // Ensure directory exists before saving
        ensureCredsDirectory();
        fs.writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2));
        console.error("Credentials saved successfully with refresh token to:", credentialsPath);
        auth.setCredentials(credentials);
        return auth;
    }
    catch (error) {
        console.error("Error refreshing token during initial auth:", error);
        return auth;
    }
}
// Try to load credentials without prompting for auth
export async function loadCredentialsQuietly() {
    console.error("Attempting to load credentials from:", credentialsPath);
    const oauth2Client = new google.auth.OAuth2(process.env.CLIENT_ID, process.env.CLIENT_SECRET);
    if (!fs.existsSync(credentialsPath)) {
        console.error("No credentials file found");
        return await loadServiceAccountCredentials();
    }
    try {
        const savedCreds = JSON.parse(fs.readFileSync(credentialsPath, "utf-8"));
        console.error("Loaded existing credentials with scopes:", savedCreds.scope);
        oauth2Client.setCredentials(savedCreds);
        const expiryDate = new Date(savedCreds.expiry_date);
        const now = new Date();
        const fiveMinutes = 5 * 60 * 1000;
        const timeToExpiry = expiryDate.getTime() - now.getTime();
        console.error("Token expiry status:", {
            expiryDate: expiryDate.toISOString(),
            timeToExpiryMinutes: Math.floor(timeToExpiry / (60 * 1000)),
            hasRefreshToken: !!savedCreds.refresh_token,
        });
        if (timeToExpiry < fiveMinutes && savedCreds.refresh_token) {
            console.error("Attempting to refresh token using refresh_token");
            try {
                const response = await oauth2Client.refreshAccessToken();
                const newCreds = {
                    ...savedCreds,
                    ...response.credentials,
                    refresh_token: response.credentials.refresh_token ?? savedCreds.refresh_token,
                };
                ensureCredsDirectory();
                fs.writeFileSync(credentialsPath, JSON.stringify(newCreds, null, 2));
                oauth2Client.setCredentials(newCreds);
                console.error("Token refreshed and saved successfully");
            }
            catch (error) {
                console.error("Failed to refresh token:", error);
                return await loadServiceAccountCredentials();
            }
        }
        if (timeToExpiry < fiveMinutes && !savedCreds.refresh_token) {
            console.error("Saved credentials are expired and do not include a refresh token");
            return await loadServiceAccountCredentials();
        }
        return oauth2Client;
    }
    catch (error) {
        console.error("Error loading credentials:", error);
        return await loadServiceAccountCredentials();
    }
}
// Get valid credentials, prompting for auth if necessary
export async function getValidCredentials(forceAuth = false) {
    if (!forceAuth) {
        const quietAuth = await loadCredentialsQuietly();
        if (quietAuth) {
            return quietAuth;
        }
    }
    return await authenticateAndSaveCredentials();
}
// Background refresh that never prompts for auth
export function setupTokenRefresh() {
    console.error("Setting up automatic token refresh interval (45 minutes)");
    return setInterval(async () => {
        try {
            console.error("Running scheduled token refresh check");
            const auth = await loadCredentialsQuietly();
            if (auth) {
                google.options({ auth });
                console.error("Completed scheduled token refresh");
            }
            else {
                console.error("Skipping token refresh - no valid credentials");
            }
        }
        catch (error) {
            console.error("Error in automatic token refresh:", error);
        }
    }, 45 * 60 * 1000);
}
