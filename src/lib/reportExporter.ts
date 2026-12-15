import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { HYCO_CORPORATE_INFO } from './hycoCompanies';

export interface ReportExportPayload {
  title: string;
  subtitle: string;
  fileNameBase: string;
  columns: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Exports tabular financial report data as a UTF-8 CSV file.
 */
export function exportReportToCSV(payload: ReportExportPayload): void {
  const escapeCell = (cell: string | number): string => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    escapeCell(payload.title),
    escapeCell(payload.subtitle),
    '',
    payload.columns.map(escapeCell).join(','),
    ...payload.rows.map((row) => row.map(escapeCell).join(',')),
  ];

  if (payload.summary && payload.summary.length > 0) {
    lines.push('');
    for (const item of payload.summary) {
      lines.push(`${escapeCell(item.label)},${escapeCell(item.value)}`);
    }
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${payload.fileNameBase}.csv`);
}

/**
 * Exports financial report data as a native Excel (.xlsx) workbook.
 */
export function exportReportToExcel(payload: ReportExportPayload): void {
  const sheetRows: (string | number)[][] = [
    [payload.title],
    [payload.subtitle],
    [`Generated: ${new Date().toISOString().split('T')[0]}`],
    [],
    payload.columns,
    ...payload.rows,
  ];

  if (payload.summary && payload.summary.length > 0) {
    sheetRows.push([]);
    sheetRows.push(['SUMMARY']);
    for (const item of payload.summary) {
      sheetRows.push([item.label, item.value]);
    }
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);

  // Auto-fit column widths based on cell content
  const colWidths = payload.columns.map((col, colIdx) => {
    const maxRowLen = payload.rows.reduce((max, row) => {
      const val = String(row[colIdx] ?? '');
      return Math.max(max, val.length);
    }, col.length);
    return { wch: Math.min(Math.max(maxRowLen + 4, 14), 42) };
  });
  worksheet['!cols'] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Financial Report');
  XLSX.writeFile(workbook, `${payload.fileNameBase}.xlsx`);
}

/**
 * Exports financial report data as a high-contrast, white-paper executive PDF.
 */
export function exportReportToPDF(payload: ReportExportPayload): void {
  const isLandscape = payload.columns.length >= 6;
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Executive Navy Header Banner (#070D18) with Gold Accent (#D4AF37)
  doc.setFillColor(7, 13, 24);
  doc.rect(0, 0, pageWidth, 72, 'F');

  doc.setFillColor(212, 175, 55);
  doc.rect(0, 72, pageWidth, 3, 'F');

  doc.setTextColor(243, 210, 112);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(HYCO_CORPORATE_INFO.companyName.toUpperCase(), 36, 26);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(payload.title, 36, 46);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(payload.subtitle, 36, 62);

  doc.text(
    `${HYCO_CORPORATE_INFO.address} • ${HYCO_CORPORATE_INFO.email}`,
    pageWidth - 36,
    26,
    { align: 'right' }
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    })}`,
    pageWidth - 36,
    62,
    { align: 'right' }
  );

  let startY = 96;

  // Optional KPI Summary strip
  if (payload.summary && payload.summary.length > 0) {
    const cardGap = 10;
    const usableWidth = pageWidth - 72;
    const cardWidth = (usableWidth - cardGap * (payload.summary.length - 1)) / payload.summary.length;

    payload.summary.forEach((item, idx) => {
      const x = 36 + idx * (cardWidth + cardGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, startY, cardWidth, 44, 4, 4, 'FD');

      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(item.label.toUpperCase(), x + 10, startY + 16);

      doc.setTextColor(15, 30, 54);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(item.value, x + 10, startY + 34);
    });

    startY += 62;
  }

  // High-contrast data table on white background
  autoTable(doc, {
    startY,
    head: [payload.columns],
    body: payload.rows.map((r) => r.map((cell) => String(cell ?? ''))),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 30, 54],
      cellPadding: 6,
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [11, 21, 38],
      textColor: [243, 210, 112],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36, bottom: 44 },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `HYCO Property Management • Confidential Financial Statement • Page ${data.pageNumber}`,
        36,
        pageHeight - 20
      );
    },
  });

  doc.save(`${payload.fileNameBase}.pdf`);
}
