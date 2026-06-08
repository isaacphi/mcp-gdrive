import { google } from "googleapis";
import zlib from "zlib";
export const schema = {
    name: "gdrive_read_file",
    description: "Read contents of a file from Google Drive",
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
};
const drive = google.drive("v3");
const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export async function readFile(args) {
    const result = await readGoogleDriveFile(args.fileId);
    return {
        content: [
            {
                type: "text",
                text: `Contents of ${result.name}:\n\n${result.contents.text || result.contents.blob}`,
            },
        ],
        isError: false,
    };
}
async function readGoogleDriveFile(fileId) {
    // First get file metadata to check mime type
    const file = await drive.files.get({
        fileId,
        fields: "mimeType,name",
    });
    // For Google Docs/Sheets/etc we need to export
    if (file.data.mimeType?.startsWith("application/vnd.google-apps")) {
        let exportMimeType;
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
        const res = await drive.files.export({ fileId, mimeType: exportMimeType }, { responseType: "text" });
        return {
            name: file.data.name || fileId,
            contents: {
                mimeType: exportMimeType,
                text: res.data,
            },
        };
    }
    // For regular files download content
    const res = await drive.files.get({ fileId, alt: "media" }, { responseType: "arraybuffer" });
    const mimeType = file.data.mimeType || "application/octet-stream";
    const isText = mimeType.startsWith("text/") || mimeType === "application/json";
    const content = Buffer.from(res.data);
    if (mimeType === DOCX_MIME_TYPE) {
        return {
            name: file.data.name || fileId,
            contents: {
                mimeType: "text/plain",
                text: extractDocxText(content),
            },
        };
    }
    return {
        name: file.data.name || fileId,
        contents: {
            mimeType,
            ...(isText
                ? { text: content.toString("utf-8") }
                : { blob: content.toString("base64") }),
        },
    };
}
function extractDocxText(content) {
    const documentXml = readZipEntry(content, "word/document.xml");
    if (!documentXml) {
        return content.toString("base64");
    }
    return wordXmlToText(documentXml.toString("utf-8"));
}
function readZipEntry(content, entryName) {
    const eocdOffset = findEndOfCentralDirectory(content);
    if (eocdOffset < 0) {
        return null;
    }
    const entries = content.readUInt16LE(eocdOffset + 10);
    let centralOffset = content.readUInt32LE(eocdOffset + 16);
    for (let index = 0; index < entries; index++) {
        if (content.readUInt32LE(centralOffset) !== 0x02014b50) {
            return null;
        }
        const method = content.readUInt16LE(centralOffset + 10);
        const compressedSize = content.readUInt32LE(centralOffset + 20);
        const fileNameLength = content.readUInt16LE(centralOffset + 28);
        const extraLength = content.readUInt16LE(centralOffset + 30);
        const commentLength = content.readUInt16LE(centralOffset + 32);
        const localHeaderOffset = content.readUInt32LE(centralOffset + 42);
        const fileNameStart = centralOffset + 46;
        const fileName = content.toString("utf-8", fileNameStart, fileNameStart + fileNameLength);
        if (fileName === entryName) {
            return readLocalZipEntry(content, localHeaderOffset, method, compressedSize);
        }
        centralOffset =
            fileNameStart + fileNameLength + extraLength + commentLength;
    }
    return null;
}
function findEndOfCentralDirectory(content) {
    const minOffset = Math.max(0, content.length - 0xffff - 22);
    for (let offset = content.length - 22; offset >= minOffset; offset--) {
        if (content.readUInt32LE(offset) === 0x06054b50) {
            return offset;
        }
    }
    return -1;
}
function readLocalZipEntry(content, localHeaderOffset, method, compressedSize) {
    if (content.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        return null;
    }
    const fileNameLength = content.readUInt16LE(localHeaderOffset + 26);
    const extraLength = content.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + fileNameLength + extraLength;
    const data = content.subarray(dataStart, dataStart + compressedSize);
    if (method === 0) {
        return data;
    }
    if (method === 8) {
        return zlib.inflateRawSync(data);
    }
    return null;
}
function wordXmlToText(xml) {
    const paragraphs = [];
    const paragraphPattern = /<w:p[\s\S]*?<\/w:p>/g;
    for (const [paragraph] of xml.matchAll(paragraphPattern)) {
        const text = paragraph
            .replace(/<w:tab\/>/g, "\t")
            .replace(/<w:br\/>/g, "\n")
            .replace(/<w:cr\/>/g, "\n");
        const runs = [];
        const textPattern = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
        for (const [, value] of text.matchAll(textPattern)) {
            runs.push(decodeXml(value));
        }
        paragraphs.push(runs.join(""));
    }
    return paragraphs.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function decodeXml(value) {
    return value
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"")
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}
