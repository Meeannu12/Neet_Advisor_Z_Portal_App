import { BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';

export interface ParsedResourceRow {
    rowNumber: number;
    data: Record<string, string>;
}

const REQUIRED_HEADERS = ['setslug', 'settitle', 'sessions'];

const ALLOWED_HEADERS = [
    ...REQUIRED_HEADERS,
    'setdescription',
    'detailtitle',
    'course',
    'displayorder',
    'grouptitle',
    'grouporder',
    'entryorder',
    'date',
    'entrytitle',
    'entrydescription',
    'links',
    'isactive',
];

function normalizeHeader(value: string): string {
    return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function formatCellValue(value: unknown): string {
    if (value === null || value === undefined) {
        return '';
    }
    if (typeof value === 'object' && 'text' in value) {
        return String((value as { text?: unknown }).text ?? '').trim();
    }
    if (typeof value === 'object' && 'result' in value) {
        return String((value as { result?: unknown }).result ?? '').trim();
    }
    return String(value).trim();
}

export async function parseResourcesImportFile(
    buffer: Buffer,
    originalName: string,
): Promise<ParsedResourceRow[]> {
    const extension = originalName.split('.').pop()?.toLowerCase();
    let rows: unknown[][] = [];

    if (extension === 'csv') {
        rows = parse(buffer, {
            bom: true,
            skip_empty_lines: true,
            trim: true,
            relax_column_count: true,
        }) as unknown[][];
    } else if (extension === 'xlsx') {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(Uint8Array.from(buffer).buffer as ArrayBuffer);
        const worksheet = workbook.worksheets[0];
        if (!worksheet) {
            throw new BadRequestException('Excel sheet not found');
        }
        worksheet.eachRow({ includeEmpty: false }, (row) => {
            const values = Array.isArray(row.values) ? row.values.slice(1) : [];
            rows.push(values.map((cell) => formatCellValue(cell)));
        });
    } else {
        throw new BadRequestException('Only CSV and XLSX files are allowed');
    }

    if (rows.length < 2) {
        throw new BadRequestException(
            'Resources file must have a header row and at least one data row',
        );
    }

    const headers = rows[0].map((cell) => normalizeHeader(formatCellValue(cell)));
    const allowedSet = new Set(ALLOWED_HEADERS);
    const seen = new Set<string>();

    for (const h of headers) {
        if (!h) continue;
        if (seen.has(h)) {
            throw new BadRequestException(`Duplicate header column: ${h}`);
        }
        if (!allowedSet.has(h)) {
            throw new BadRequestException(`Unsupported header column: ${h}`);
        }
        seen.add(h);
    }

    const missing = REQUIRED_HEADERS.filter((req) => !seen.has(req));
    if (missing.length > 0) {
        throw new BadRequestException(
            `Missing required columns: ${missing.join(', ')}`,
        );
    }

    const parsed: ParsedResourceRow[] = [];
    for (let i = 1; i < rows.length; i++) {
        const rawRow = rows[i];
        const data: Record<string, string> = {};
        let hasValue = false;

        for (let col = 0; col < headers.length; col++) {
            const header = headers[col];
            if (!header) continue;
            const cell = formatCellValue(rawRow[col]);
            if (cell) hasValue = true;
            data[header] = cell;
        }

        if (hasValue) {
            parsed.push({ rowNumber: i + 1, data });
        }
    }

    return parsed;
}
