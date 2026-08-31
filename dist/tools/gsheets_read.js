import { google } from "googleapis";
export const schema = {
    name: "gsheets_read",
    description: "Read data from a Google Spreadsheet with flexible options for ranges and formatting",
    inputSchema: {
        type: "object",
        properties: {
            spreadsheetId: {
                type: "string",
                description: "The ID of the spreadsheet to read",
            },
            ranges: {
                type: "array",
                items: {
                    type: "string",
                },
                description: "Optional array of A1 notation ranges like ['Sheet1!A1:B10'] or tab names like ['03-2026']. If not provided, reads first sheet.",
            },
            sheetId: {
                type: "number",
                description: "Optional specific sheet ID to read. If not provided with ranges, reads first sheet.",
            },
        },
        required: ["spreadsheetId"],
    },
};
function sheetsApi() {
    return google.sheets({ version: "v4" });
}
// Read a spreadsheet by exporting it as CSV through the Drive API. This uses
// the full `drive` scope (which is what the service account is delegated for)
// rather than the Sheets API `spreadsheets` scope.
async function readAsCsv(spreadsheetId) {
    const drive = google.drive({ version: "v3" });
    const res = await drive.files.export({ fileId: spreadsheetId, mimeType: "text/csv" }, { responseType: "text" });
    return res.data;
}
function csvToJson(csv) {
    // Minimal CSV parser handling quoted fields, commas, newlines inside quotes.
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < csv.length; i++) {
        const ch = csv[i];
        if (inQuotes) {
            if (ch === '"') {
                if (csv[i + 1] === '"') {
                    field += '"';
                    i++;
                }
                else {
                    inQuotes = false;
                }
            }
            else {
                field += ch;
            }
        }
        else {
            if (ch === '"') {
                inQuotes = true;
            }
            else if (ch === ",") {
                row.push(field);
                field = "";
            }
            else if (ch === "\n" || ch === "\r") {
                if (ch === "\r" && csv[i + 1] === "\n")
                    i++;
                row.push(field);
                field = "";
                rows.push(row);
                row = [];
            }
            else {
                field += ch;
            }
        }
    }
    if (field !== "" || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    const headers = rows.length > 0 ? rows[0] : [];
    return { headers, rows: rows.slice(1) };
}
// Fetch the list of sheets (title + numeric sheetId) for a spreadsheet.
async function listSheets(spreadsheetId) {
    const res = await sheetsApi().spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties",
    });
    return (res.data.sheets ?? []).map((s) => ({
        title: s.properties?.title ?? "",
        sheetId: s.properties?.sheetId ?? 0,
    }));
}
// Resolve a range string like "03-2026", "03-2026!A1:Q250", or "Sheet1!A1:B10"
// into an A1 range safe for the Sheets API. A bare tab name becomes the whole
// sheet (quoted), a "Name!Range" form is passed through with the name quoted.
function normalizeRange(range) {
    const bang = range.indexOf("!");
    if (bang === -1) {
        // Whole-sheet reference by tab name.
        return `'${range.replace(/'/g, "''")}'`;
    }
    const tab = range.slice(0, bang).replace(/'/g, "''");
    const cellRange = range.slice(bang + 1);
    return `'${tab}'!${cellRange}`;
}
async function readViaSheetsApi(spreadsheetId, ranges) {
    const normalized = ranges.map(normalizeRange);
    const res = await sheetsApi().spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: normalized,
    });
    const valueRanges = res.data.valueRanges ?? [];
    // Build a sheetId lookup so we can annotate each result with its real id.
    let sheetList = [];
    try {
        sheetList = await listSheets(spreadsheetId);
    }
    catch {
        sheetList = [];
    }
    return valueRanges.map((vr, idx) => {
        const values = (vr.values ?? []).map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
        const headers = values.length > 0 ? values[0] : [];
        const rows = values.slice(1);
        // Determine the actual tab title from the returned range or lookup.
        let sheetName = ranges[idx] ?? "Sheet1";
        let sheetId = null;
        const returnedRange = vr.range ?? "";
        const m = returnedRange.match(/^'((?:[^']|'')*)'!/);
        if (m) {
            sheetName = m[1].replace(/''/g, "'");
            const match = sheetList.find((s) => s.title === sheetName);
            sheetId = match ? match.sheetId : null;
        }
        return { sheetName, sheetId, headers, rows };
    });
}
export async function readSheet(args) {
    try {
        let sheets;
        if (args.ranges && args.ranges.length > 0) {
            // Named ranges (tab names or A1 ranges) → Sheets API.
            sheets = await readViaSheetsApi(args.spreadsheetId, args.ranges);
        }
        else if (args.sheetId !== undefined && args.sheetId !== null) {
            // Resolve the numeric sheetId to a tab title, then read it.
            const list = await listSheets(args.spreadsheetId);
            const match = list.find((s) => s.sheetId === args.sheetId);
            if (!match) {
                throw new Error(`No sheet found with sheetId ${args.sheetId}`);
            }
            sheets = await readViaSheetsApi(args.spreadsheetId, [match.title]);
        }
        else {
            // No ranges / no sheetId → fall back to the first-tab CSV export.
            const csv = await readAsCsv(args.spreadsheetId);
            const { headers, rows } = csvToJson(csv);
            sheets = [{ sheetName: "Sheet1", sheetId: null, headers, rows }];
        }
        const result = {
            spreadsheetId: args.spreadsheetId,
            sheets,
        };
        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify(result, null, 2),
                },
            ],
            isError: false,
        };
    }
    catch (error) {
        return {
            content: [
                {
                    type: "text",
                    text: `Error reading spreadsheet: ${error.message}`,
                },
            ],
            isError: true,
        };
    }
}
