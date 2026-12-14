import { BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';

export type ToolsImportDatasetType =
    | 'allotment-mapping'
    | 'seat-increases'
    | 'merit-lists';

export interface ParsedToolsRow {
    rowNumber: number;
    data: Record<string, string>;
}

const HEADER_SPEC: Record<
    ToolsImportDatasetType,
    { required: string[]; allowed: string[] }
> = {
    'allotment-mapping': {
        required: ['counsellingtype', 'session', 'round'],
        allowed: [
            'counsellingtype',
            'session',
            'round',
            'course',
            'candidatekey',
            'airank',
            'staterank',
            'quotaname',
            'categoryname',
            'institutename',
            'state',
            'institutetype',
            'programname',
            'coursetype',
            'degreetype',
            'admitted',
            'admissionstatus',
            'joinedstatus',
            'isunallottedmeritcandidate',
            'ispublished',
        ],
    },
    'seat-increases': {
        required: ['session', 'state', 'institutename', 'programname', 'fromseats', 'toseats'],
        allowed: [
            'session',
            'course',
            'state',
            'institutename',
            'instituteshortname',
            'institutetype',
            'programname',
            'coursetype',
            'degreetype',
            'fromseats',
            'toseats',
            'remarks',
            'ispublished',
        ],
    },
    'merit-lists': {
        required: ['counsellingtype', 'session', 'listtype', 'serialnumber', 'rollnumber'],
        allowed: [
            'counsellingtype',
            'session',
            'course',
            'listtype',
            'listtypename',
            'round',
            'serialnumber',
            'rollnumber',
            'marks',
            'allindiarank',
            'staterank',
            'categories',
            'ispublished',
        ],
    },
};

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

export async function parseToolsImportFile(
    buffer: Buffer,
    originalName: string,
    datasetType: ToolsImportDatasetType,
): Promise<ParsedToolsRow[]> {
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
        throw new BadRequestException('Import file must have header and at least one data row');
    }

    const spec = HEADER_SPEC[datasetType];
    const allowedSet = new Set(spec.allowed);
    const headers = rows[0].map((cell) => normalizeHeader(formatCellValue(cell)));

    const seen = new Set<string>();
    for (const h of headers) {
        if (!h) continue;
        if (seen.has(h)) {
            throw new BadRequestException(`Duplicate header column: ${h}`);
        }
        if (!allowedSet.has(h)) {
            throw new BadRequestException(
                `Unsupported column header "${h}" for ${datasetType} import`,
            );
        }
        seen.add(h);
    }

    const missing = spec.required.filter((req) => !seen.has(req));
    if (missing.length > 0) {
        throw new BadRequestException(
            `Missing required columns for ${datasetType} import: ${missing.join(', ')}`,
        );
    }

    const parsed: ParsedToolsRow[] = [];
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
