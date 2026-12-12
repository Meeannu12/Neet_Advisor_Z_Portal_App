import { BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';

export type InsightsImportType = 'allotments' | 'seat-matrix';

export interface ParsedInsightsRow {
    rowNumber: number;
    data: Record<string, string>;
}

const SEAT_LOOKUP_OR_CREATE_HEADERS = [
    'collegeseatId'.toLowerCase(),
    'collegename',
    'state',
    'course',
    'programname',
    'counsellingtype',
    'quotaname',
    'institutetype',
    'annualtuitionfee',
];

const ALLOTMENT_HEADERS = [
    ...SEAT_LOOKUP_OR_CREATE_HEADERS,
    'session',
    'round',
    'candidatecategory',
    'ranktype',
    'stateid',
    'allottedrank',
    'choicenumber',
    'vacancies',
    'remarks',
];

const SEAT_MATRIX_HEADERS = [
    ...SEAT_LOOKUP_OR_CREATE_HEADERS,
    'session',
    'round',
    'candidatecategory',
    'displayvalue',
    'totalseats',
    'availableseats',
    'allottedseats',
    'vacancies',
    'remarks',
];

export async function parseInsightsImportFile(
    buffer: Buffer,
    originalName: string,
    explicitType?: InsightsImportType,
): Promise<{ type: InsightsImportType; rows: ParsedInsightsRow[] }> {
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

        worksheet.eachRow((row) => {
            const values = row.values as unknown[];
            rows.push(values.slice(1));
        });
    } else {
        throw new BadRequestException('Only CSV and XLSX files are allowed');
    }

    if (rows.length < 2) {
        throw new BadRequestException('File must contain headers and at least one data row');
    }

    const headers = rows[0].map((header) =>
        String(header ?? '')
            .trim()
            .toLowerCase()
            .replace(/[\s_-]+/g, ''),
    );

    const detectedType: InsightsImportType =
        explicitType ??
        (headers.includes('allottedrank')
            ? 'allotments'
            : headers.includes('availableseats') || headers.includes('allottedseats')
              ? 'seat-matrix'
              : (() => {
                    throw new BadRequestException(
                        'Unable to detect import type. Include allottedRank (for allotments) or availableSeats/allottedSeats (for seat-matrix), or pass ?type=allotments|seat-matrix',
                    );
                })());

    const allowedHeaders =
        detectedType === 'allotments' ? ALLOTMENT_HEADERS : SEAT_MATRIX_HEADERS;
    const requiredCore =
        detectedType === 'allotments'
            ? ['session', 'round', 'candidatecategory', 'allottedrank']
            : ['session', 'round', 'candidatecategory', 'totalseats'];

    const missingCore = requiredCore.filter((req) => !headers.includes(req));
    if (missingCore.length > 0) {
        throw new BadRequestException(`Missing required columns: ${missingCore.join(', ')}`);
    }

    const hasSeatId = headers.includes('collegeseatId'.toLowerCase());
    const hasSeatTuple = ['collegename', 'state', 'course', 'programname', 'counsellingtype', 'quotaname'].every(
        (h) => headers.includes(h),
    );
    if (!hasSeatId && !hasSeatTuple) {
        throw new BadRequestException(
            'File must include collegeSeatId or (collegeName, state, course, programName, counsellingType, quotaName)',
        );
    }

    const invalidHeaders = headers.filter((h) => h && !allowedHeaders.includes(h));
    if (invalidHeaders.length > 0) {
        throw new BadRequestException(`Unsupported columns: ${invalidHeaders.join(', ')}`);
    }

    const parsedRows: ParsedInsightsRow[] = [];
    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const rowData: Record<string, string> = {};
        let hasAnyValue = false;

        for (let col = 0; col < headers.length; col++) {
            const key = headers[col];
            if (!key) continue;
            const value = String(row[col] ?? '').trim();
            if (value) hasAnyValue = true;
            rowData[key] = value;
        }

        if (hasAnyValue) {
            parsedRows.push({ rowNumber: i + 1, data: rowData });
        }
    }

    return { type: detectedType, rows: parsedRows };
}

