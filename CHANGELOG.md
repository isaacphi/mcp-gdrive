# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-01-08

### Added

- **Service Account Authentication Support**: Added automatic detection and support for Google service account authentication via the `GOOGLE_SERVICE_ACCOUNT_JSON` environment variable
- New function `hasServiceAccountCredentials()` to detect service account credentials
- New function `getServiceAccountAuth()` to create service account auth client
- Modified `getValidCredentials()` to prioritize service account authentication when available
- Modified `setupTokenRefresh()` to skip token refresh for service accounts (not needed)
- Full backward compatibility with existing OAuth2 authentication flow

### Benefits

- **No Browser Interaction Required**: Perfect for server-side automation and headless environments
- **CI/CD Compatible**: Can be used in continuous integration/deployment pipelines
- **Production Ready**: Suitable for production server deployments
- **Simplified Token Management**: No need to handle OAuth token refresh for service accounts
- **Flexible Authentication**: Automatically detects and uses service account when available, falls back to OAuth2 otherwise

### Changed

- Updated package name from `@isaacphi/mcp-gdrive` to `@asherjn/mcp-gdrive-service-account`
- Updated version to 1.0.0
- Enhanced README with comprehensive service account setup and usage documentation
- Added service account troubleshooting guide
- Added comparison table between service account and OAuth2 authentication methods
- Added migration guide from OAuth2 to service account

### Technical Details

The authentication flow now works as follows:

1. **Priority 1**: Check for `GOOGLE_SERVICE_ACCOUNT_JSON` environment variable
   - If found and valid, use service account authentication (no browser needed)
   - Service accounts don't require token refresh
2. **Priority 2**: Fall back to OAuth2 authentication
   - Use existing OAuth2 flow with browser-based user consent
   - Automatic token refresh every 45 minutes

### Upstream

This fork is based on [@isaacphi/mcp-gdrive](https://github.com/isaacphi/mcp-gdrive) v0.2.0, which includes code originally developed by Anthropic, PBC.

---

## Notes

- For OAuth2 authentication changes and earlier history, see the [original repository](https://github.com/isaacphi/mcp-gdrive)
- This fork maintains full compatibility with the original OAuth2 authentication method
