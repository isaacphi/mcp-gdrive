# mcp-gdrive — Google Drive MCP Server

## 專案概述

整合 Google Drive 的 MCP (Model Context Protocol) Server，讓 AI 可以搜尋、讀取、寫入 Google Drive 檔案與 Google Sheets。

基於 Anthropic 官方 MCP servers 範本修改而來（MIT License）。

## 主要功能

| Tool | 功能 |
|------|------|
| `gdrive_search` | 搜尋 Google Drive 檔案 |
| `gdrive_read` | 讀取檔案內容 |
| `sheets_read` | 讀取 Google Sheets |
| `sheets_write` | 寫入 Google Sheets |

## 技術棧

- TypeScript / Node.js
- MCP SDK
- Google Drive API v3
- Google Sheets API v4

## 快速啟動

```bash
npm install
npm run build
# 設定 OAuth credentials
node dist/index.js
```

## 重要檔案

- `auth.ts` — Google OAuth 認證邏輯
- `dist/` — 編譯輸出

## 注意事項

- 需要 Google Cloud Project 並啟用 Drive & Sheets API
- OAuth token 存於本機，不應 commit
