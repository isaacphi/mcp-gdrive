# Google Drive MCP Server with Service Account Support

This MCP server integrates with Google Drive to allow listing, reading, and searching files, as well as the ability to read and write to Google Sheets.

**🆕 This fork adds service account authentication support** - perfect for server-side automation, CI/CD pipelines, and production deployments that don't require browser-based authentication.

This project includes code originally developed by Anthropic, PBC and Phil Isaac, licensed under the MIT License. Original repository: [@isaacphi/mcp-gdrive](https://github.com/isaacphi/mcp-gdrive)

## Components

### Tools

- **gdrive_search**

  - **Description**: Search for files in Google Drive.
  - **Input**:
    - `query` (string): Search query.
    - `pageToken` (string, optional): Token for the next page of results.
    - `pageSize` (number, optional): Number of results per page (max 100).
  - **Output**: Returns file names and MIME types of matching files.

- **gdrive_read_file**

  - **Description**: Read contents of a file from Google Drive.
  - **Input**:
    - `fileId` (string): ID of the file to read.
  - **Output**: Returns the contents of the specified file.

- **gsheets_read**

  - **Description**: Read data from a Google Spreadsheet with flexible options for ranges and formatting.
  - **Input**:
    - `spreadsheetId` (string): The ID of the spreadsheet to read.
    - `ranges` (array of strings, optional): Optional array of A1 notation ranges (e.g., `['Sheet1!A1:B10']`). If not provided, reads the entire sheet.
    - `sheetId` (number, optional): Specific sheet ID to read. If not provided with ranges, reads the first sheet.
  - **Output**: Returns the specified data from the spreadsheet.

- **gsheets_update_cell**
  - **Description**: Update a cell value in a Google Spreadsheet.
  - **Input**:
    - `fileId` (string): ID of the spreadsheet.
    - `range` (string): Cell range in A1 notation (e.g., `'Sheet1!A1'`).
    - `value` (string): New cell value.
  - **Output**: Confirms the updated value in the specified cell.

### Resources

The server provides access to Google Drive files:

- **Files** (`gdrive:///<file_id>`)
  - Supports all file types
  - Google Workspace files are automatically exported:
    - Docs → Markdown
    - Sheets → CSV
    - Presentations → Plain text
    - Drawings → PNG
  - Other files are provided in their native format

## Authentication Methods

This server supports two authentication methods:

1. **Service Account Authentication** (Recommended for automation) - No browser interaction required
2. **OAuth2 Authentication** (Original method) - Requires browser-based user consent

### Service Account Authentication (New!)

Service account authentication is ideal for:
- Server-side automation
- CI/CD pipelines
- Production deployments
- Headless environments
- Any scenario where browser interaction is not possible

#### Setting up Service Account Authentication

1. [Create a new Google Cloud project](https://console.cloud.google.com/projectcreate)
2. [Enable the Google Drive API](https://console.cloud.google.com/workspace-api/products)
3. Enable [Google Sheets API](https://console.cloud.google.com/apis/api/sheets.googleapis.com/) and [Google Docs API](https://console.cloud.google.com/marketplace/product/google/docs.googleapis.com)
4. [Create a Service Account](https://console.cloud.google.com/iam-admin/serviceaccounts)
   - Go to "IAM & Admin" → "Service Accounts"
   - Click "Create Service Account"
   - Give it a descriptive name (e.g., "MCP GDrive Service Account")
   - Grant it necessary roles (optional, depending on your use case)
   - Click "Done"
5. **Create and Download Service Account Key**
   - Click on the created service account
   - Go to "Keys" tab
   - Click "Add Key" → "Create new key"
   - Choose "JSON" format
   - Save the downloaded JSON file securely
6. **Find Your Service Account Email**
   - Open the downloaded JSON key file
   - Look for the `client_email` field - this is your service account email
   - It will look like: `your-service-account@your-project.iam.gserviceaccount.com`
   - Copy this email address - you'll need it in the next step
7. **Share Google Drive files/folders with the service account**
   
   ⚠️ **Important**: You must complete this step BEFORE trying to access files through the MCP server. The service account only has access to explicitly shared items.
   
   To share files/folders:
   - Open Google Drive in your browser
   - Right-click the file or folder you want the MCP server to access
   - Click "Share"
   - In the "Add people and groups" field, paste the service account email
   - Choose permission level:
     - **Viewer** - for read-only access (gdrive_search, gdrive_read_file, gsheets_read)
     - **Editor** - for read/write access (includes gsheets_update_cell)
   - Click "Send" (you can uncheck "Notify people" - the service account won't read emails)
   
   💡 **Note**: The service account won't appear in your Google Drive interface. It's only for programmatic access. You'll see it listed under "People with access" when you check sharing permissions on files/folders.

#### Using Service Account Authentication

Set the `GOOGLE_SERVICE_ACCOUNT_JSON` environment variable to the path of your service account JSON key file:

```json
{
  "mcpServers": {
    "gdrive": {
      "command": "npx",
      "args": ["-y", "@asherjn/mcp-gdrive-service-account"],
      "env": {
        "GOOGLE_SERVICE_ACCOUNT_JSON": "/path/to/service-account-key.json"
      }
    }
  }
}
```

**That's it!** No browser authentication, no OAuth tokens to manage. The server will automatically detect and use service account authentication when the `GOOGLE_SERVICE_ACCOUNT_JSON` environment variable is set.

### OAuth2 Authentication (Original Method)

## Getting started with OAuth2

1. [Create a new Google Cloud project](https://console.cloud.google.com/projectcreate)
2. [Enable the Google Drive API](https://console.cloud.google.com/workspace-api/products)
3. [Configure an OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent) ("internal" is fine for testing)
4. Add OAuth scopes `https://www.googleapis.com/auth/drive.readonly`, `https://www.googleapis.com/auth/spreadsheets`
5. In order to allow interaction with sheets and docs you will also need to enable the [Google Sheets API](https://console.cloud.google.com/apis/api/sheets.googleapis.com/) and [Google Docs API](https://console.cloud.google.com/marketplace/product/google/docs.googleapis.com) in your workspaces Enabled API and Services section.
6. [Create an OAuth Client ID](https://console.cloud.google.com/apis/credentials/oauthclient) for application type "Desktop App"
7. Download the JSON file of your client's OAuth keys
8. Rename the key file to `gcp-oauth.keys.json` and place into the path you specify with `GDRIVE_CREDS_DIR` (i.e. `/Users/username/.config/mcp-gdrive`)
9. Note your OAuth Client ID and Client Secret. They must be provided as environment variables along with your configuration directory.
10. You will also need to setup a .env file within the project with the following fields. You can find the Client ID and Client Secret in the Credentials section of the Google Cloud Console.

```
GDRIVE_CREDS_DIR=/path/to/config/directory
CLIENT_ID=<CLIENT_ID>
CLIENT_SECRET=<CLIENT_SECRET>
```

Make sure to build the server with either `npm run build` or `npm run watch`.

### Authentication

Next you will need to run `node ./dist/index.js` to trigger the authentication step

You will be prompted to authenticate with your browser. You must authenticate with an account in the same organization as your Google Cloud project.

Your OAuth token is saved in the directory specified by the `GDRIVE_CREDS_DIR` environment variable.

![Authentication Prompt](https://i.imgur.com/TbyV6Yq.png)

### Usage with Desktop App

#### With Service Account (Recommended)

```json
{
  "mcpServers": {
    "gdrive": {
      "command": "npx",
      "args": ["-y", "@asherjn/mcp-gdrive-service-account"],
      "env": {
        "GOOGLE_SERVICE_ACCOUNT_JSON": "/path/to/service-account-key.json"
      }
    }
  }
}
```

#### With OAuth2

```json
{
  "mcpServers": {
    "gdrive": {
      "command": "npx",
      "args": ["-y", "@asherjn/mcp-gdrive-service-account"],
      "env": {
        "CLIENT_ID": "<CLIENT_ID>",
        "CLIENT_SECRET": "<CLIENT_SECRET>",
        "GDRIVE_CREDS_DIR": "/path/to/config/directory"
      }
    }
  }
}
```

## Local Development

To use this server locally during development:

1. Clone the repository:
   ```bash
   git clone https://github.com/asherjn/mcp-gdrive-service-account.git
   cd mcp-gdrive-service-account
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the server:
   ```bash
   npm run build
   ```

4. Configure your MCP client to use the local build:
   ```json
   {
     "mcpServers": {
       "gdrive": {
         "command": "node",
         "args": ["/path/to/mcp-gdrive-service-account/dist/index.js"],
         "env": {
           "GOOGLE_SERVICE_ACCOUNT_JSON": "/path/to/service-account-key.json"
         }
       }
     }
   }
   ```

## Comparison: Service Account vs OAuth2

| Feature | Service Account | OAuth2 |
|---------|----------------|--------|
| Browser Required | ❌ No | ✅ Yes |
| Production Ready | ✅ Yes | ⚠️ Limited |
| CI/CD Compatible | ✅ Yes | ❌ No |
| Token Refresh | ❌ Not needed | ✅ Required |
| Setup Complexity | 🟢 Simple | 🟡 Moderate |
| File Access | Must be shared with SA | User's files |

## Migration from OAuth2 to Service Account

1. Follow the service account setup steps above
2. Share your Google Drive files/folders with the service account email
3. Update your configuration to use `GOOGLE_SERVICE_ACCOUNT_JSON` instead of OAuth2 credentials
4. Remove the OAuth2 environment variables (`CLIENT_ID`, `CLIENT_SECRET`, `GDRIVE_CREDS_DIR`)

## Troubleshooting

### Service Account Issues

**Problem**: "Permission denied" or "File not found" errors

**Solution**: Make sure you've shared the Google Drive files/folders with your service account email address (found in the JSON key file).

**Problem**: "Service account not found"

**Solution**: Verify that the `GOOGLE_SERVICE_ACCOUNT_JSON` environment variable points to the correct JSON key file path and that the file exists.

### OAuth2 Issues

See the original [mcp-gdrive documentation](https://github.com/isaacphi/mcp-gdrive) for OAuth2 troubleshooting.

## Contributing Back

This fork was created to add service account authentication support. If you'd like to see this feature in the original repository, please consider:

1. Opening an issue in the [original repository](https://github.com/isaacphi/mcp-gdrive)
2. Voting for service account support
3. Contributing to merge this functionality upstream

## License

This MCP server is licensed under the MIT License. This means you are free to use, modify, and distribute the software, subject to the terms and conditions of the MIT License. For more details, please see the LICENSE file in the project repository.
