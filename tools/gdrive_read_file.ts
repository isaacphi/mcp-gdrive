import { google } from "googleapis";
import { GDriveReadFileInput, InternalToolResponse } from "./types.js";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

export const schema = {
  name: "gdrive_read_file",
  description: "Read contents of a file from Google Drive. Binary files (PDF, images, etc.) are saved locally and the file path is returned.",
  inputSchema: {
    type: "object",
    properties: {
      fileId: {
        type: "string",
        description: "ID of the file to read",
      },
    },
    required: ["fileId"],
  },
} as const;

const drive = google.drive("v3");
const DOWNLOAD_DIR = path.join(os.tmpdir(), "gdrive-downloads");

interface FileContent {
  uri?: string;
  mimeType: string;
  text?: string;
  blob?: string;
}

export async function readFile(
  args: GDriveReadFileInput,
): Promise<InternalToolResponse> {
  const result = await readGoogleDriveFile(args.fileId);

  if (result.localPath) {
    return {
      content: [
        {
          type: "text",
          text: `File "${result.name}" (${result.contents.mimeType}) saved to:\n${result.localPath}\n\nUse the Read tool to view its contents.`,
        },
      ],
      isError: false,
    };
  }

  return {
    content: [
      {
        type: "text",
        text: `Contents of ${result.name}:\n\n${result.contents.text}`,
      },
    ],
    isError: false,
  };
}

async function readGoogleDriveFile(
  fileId: string,
): Promise<{ name: string; contents: FileContent; localPath?: string }> {
  // First get file metadata to check mime type
  const file = await drive.files.get({
    fileId,
    fields: "mimeType,name",
    supportsAllDrives: true,
  });

  // For Google Docs/Sheets/etc we need to export
  if (file.data.mimeType?.startsWith("application/vnd.google-apps")) {
    let exportMimeType: string;
    switch (file.data.mimeType) {
      case "application/vnd.google-apps.document":
        exportMimeType = "text/markdown";
        break;
      case "application/vnd.google-apps.spreadsheet":
        exportMimeType = "text/csv";
        break;
      case "application/vnd.google-apps.presentation":
        exportMimeType = "text/plain";
        break;
      case "application/vnd.google-apps.drawing":
        exportMimeType = "image/png";
        break;
      default:
        exportMimeType = "text/plain";
    }

    const res = await drive.files.export(
      { fileId, mimeType: exportMimeType },
      { responseType: "text" },
    );

    return {
      name: file.data.name || fileId,
      contents: {
        mimeType: exportMimeType,
        text: res.data as string,
      },
    };
  }

  // For regular files download content
  const res = await drive.files.get(
    { fileId, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" },
  );
  const mimeType = file.data.mimeType || "application/octet-stream";
  const isText =
    mimeType.startsWith("text/") || mimeType === "application/json";
  const content = Buffer.from(res.data as ArrayBuffer);

  // Binary files: save locally and return the path
  if (!isText) {
    const localPath = saveToLocal(file.data.name || fileId, content);
    return {
      name: file.data.name || fileId,
      contents: { mimeType },
      localPath,
    };
  }

  // Text files: return content directly
  return {
    name: file.data.name || fileId,
    contents: {
      mimeType,
      text: content.toString("utf-8"),
    },
  };
}

function saveToLocal(fileName: string, content: Buffer): string {
  if (!fs.existsSync(DOWNLOAD_DIR)) {
    fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
  }
  const filePath = path.join(DOWNLOAD_DIR, fileName);
  fs.writeFileSync(filePath, content);
  return filePath;
}

