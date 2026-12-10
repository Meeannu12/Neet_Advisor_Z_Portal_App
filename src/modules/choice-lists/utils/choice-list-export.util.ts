export interface ExportableChoiceItem {
    priorityOrder: number;
    collegeName: string;
    state: string;
    instituteType: string;
    programName: string;
    counsellingType: string;
    quotaName: string;
    seatCategory?: string | null;
    annualTuitionFee: number;
    stipendAmount: number | null;
    bondYears: number;
    bondPenalty: string | null;
    bedsCount: number | null;
    closingRank: number | null;
    chanceTag: string;
    userChanceTag?: string | null;
    notes: string | null;
}

export interface ExportableChoiceListMeta {
    title: string;
    course: string;
    session: string;
    round: string;
    counsellingType: string | null;
    neetRank: number | null;
    candidateCategory: string | null;
    items: ExportableChoiceItem[];
}

function escapeCsvCell(value: unknown): string {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

/**
 * Builds a UTF-8 CSV buffer for a choice list.
 */
export function buildChoiceListCsv(detail: ExportableChoiceListMeta): Buffer {
    const headers = [
        'Priority',
        'College Name',
        'State',
        'Institute Type',
        'Program',
        'Counselling Type',
        'Quota',
        'Category',
        'Annual Fee',
        'Stipend',
        'Bond (Years)',
        'Bond Penalty',
        'Beds',
        'Closing Rank',
        'Chance',
        'User Mark',
        'Notes',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const item of detail.items) {
        lines.push(
            [
                item.priorityOrder,
                item.collegeName,
                item.state,
                item.instituteType,
                item.programName,
                item.counsellingType,
                item.quotaName,
                item.seatCategory ?? '-',
                item.annualTuitionFee,
                item.stipendAmount ?? '-',
                item.bondYears,
                item.bondPenalty ?? '-',
                item.bedsCount ?? '-',
                item.closingRank ?? '-',
                item.chanceTag,
                item.userChanceTag ?? '-',
                item.notes ?? '',
            ]
                .map(escapeCsvCell)
                .join(','),
        );
    }

    return Buffer.from(lines.join('\r\n'), 'utf-8');
}

function escapePdfText(text: string): string {
    return text
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');
}

function truncateText(value: string, maxLen: number): string {
    if (value.length <= maxLen) return value;
    return `${value.slice(0, Math.max(0, maxLen - 3))}...`;
}

/**
 * Generates a lightweight, multi-page PDF 1.4 document with Helvetica fonts
 * requiring no external runtime binaries or font files.
 */
export function buildChoiceListPdf(detail: ExportableChoiceListMeta): Buffer {
    const pageWidth = 842; // A4 Landscape
    const pageHeight = 595;
    const marginLeft = 36;
    const lineHeight = 16;
    const startY = 545;
    const minY = 48;

    const pages: string[] = [];
    let commands: string[] = [];
    let y = startY;

    const addText = (x: number, yPos: number, text: string, bold = false, size = 9) => {
        const font = bold ? '/F2' : '/F1';
        commands.push(`BT ${font} ${size} Tf 1 0 0 1 ${x} ${yPos} Tm (${escapePdfText(text)}) Tj ET`);
    };

    const drawHeader = (pageNum: number) => {
        addText(marginLeft, startY, `Choice List: ${truncateText(detail.title, 70)}`, true, 13);
        const subtitle = [
            `Course: ${detail.course || '-'}`,
            `Session: ${detail.session || '-'}`,
            `Round: ${detail.round || '-'}`,
            `Rank: ${detail.neetRank ?? '-'}`,
            `Category: ${detail.candidateCategory ?? '-'}`,
            `Page ${pageNum}`,
        ].join('   |   ');
        addText(marginLeft, startY - 18, subtitle, false, 8);

        const headerY = startY - 40;
        addText(marginLeft, headerY, '#', true, 9);
        addText(marginLeft + 28, headerY, 'Institute', true, 9);
        addText(marginLeft + 250, headerY, 'State', true, 9);
        addText(marginLeft + 340, headerY, 'Program', true, 9);
        addText(marginLeft + 445, headerY, 'Quota', true, 9);
        addText(marginLeft + 545, headerY, 'Fee', true, 9);
        addText(marginLeft + 615, headerY, 'Closing', true, 9);
        addText(marginLeft + 680, headerY, 'Chance', true, 9);

        commands.push(`0.5 w ${marginLeft} ${headerY - 5} m ${pageWidth - marginLeft} ${headerY - 5} l S`);
        y = headerY - 20;
    };

    drawHeader(1);

    if (detail.items.length === 0) {
        addText(marginLeft, y, 'No choices added to this list yet.', false, 10);
    } else {
        for (const item of detail.items) {
            if (y < minY) {
                pages.push(commands.join('\n'));
                commands = [];
                drawHeader(pages.length + 1);
            }

            addText(marginLeft, y, String(item.priorityOrder), false, 8);
            addText(marginLeft + 28, y, truncateText(item.collegeName, 40), false, 8);
            addText(marginLeft + 250, y, truncateText(item.state, 15), false, 8);
            addText(marginLeft + 340, y, truncateText(item.programName, 18), false, 8);
            addText(marginLeft + 445, y, truncateText(item.quotaName, 18), false, 8);
            addText(marginLeft + 545, y, String(item.annualTuitionFee), false, 8);
            addText(marginLeft + 615, y, String(item.closingRank ?? '-'), false, 8);
            addText(marginLeft + 680, y, item.userChanceTag || item.chanceTag, false, 8);

            y -= lineHeight;
        }
    }

    pages.push(commands.join('\n'));

    // Assemble PDF objects:
    // 1: Catalog, 2: Pages, 3: Helvetica (/F1), 4: Helvetica-Bold (/F2), then per page (Page + Content)
    const objects: string[] = [];
    const pageObjectIds: number[] = [];

    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push(''); // placeholder for Pages object 2
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

    for (const contentStream of pages) {
        const pageObjNum = objects.length + 1;
        const contentObjNum = pageObjNum + 1;
        pageObjectIds.push(pageObjNum);

        objects.push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
        );
        const byteLen = Buffer.byteLength(contentStream, 'utf8');
        objects.push(`<< /Length ${byteLen} >>\nstream\n${contentStream}\nendstream`);
    }

    objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;

    const chunks: string[] = ['%PDF-1.4\n'];
    const offsets: number[] = [0];
    let currentOffset = Buffer.byteLength(chunks[0], 'utf8');

    for (let i = 0; i < objects.length; i++) {
        offsets.push(currentOffset);
        const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
        chunks.push(objStr);
        currentOffset += Buffer.byteLength(objStr, 'utf8');
    }

    const xrefOffset = currentOffset;
    const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
    for (let i = 1; i <= objects.length; i++) {
        xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    chunks.push(xrefLines.join(''), trailer);
    return Buffer.from(chunks.join(''), 'utf8');
}
