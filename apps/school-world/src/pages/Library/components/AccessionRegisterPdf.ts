import { jsPDF } from 'jspdf';
import { Book, formatShortDate, LibrarySettings, TODAY_ISO } from '../types';
import { exportCsvFile } from './ModuleShared';

export interface AccessionRegisterRow {
  srNo: number;
  acquiredDate: string;
  accessionNo: string;
  authorTitle: string;
  publisherYear: string;
  pages: number | null;
  callRack: string;
  sourceBill: string;
  cost: number | null;
  statusRemark: string;
}

export function buildAccessionRegisterRows(
  books: Book[],
  options?: { fromDate?: string; toDate?: string; rackFilter?: string; statusFilter?: string }
): AccessionRegisterRow[] {
  const flat: Array<{
    acquiredDate: string;
    accessionNo: string;
    book: Book;
    status: string;
    condition: string;
    rackLocation: string;
    notes?: string;
  }> = [];

  for (const book of books) {
    for (const copy of book.copies) {
      const acq = copy.acquiredDate || book.addedDate;
      if (options?.fromDate && acq < options.fromDate) continue;
      if (options?.toDate && acq > options.toDate) continue;
      if (
        options?.rackFilter &&
        options.rackFilter !== 'All' &&
        !copy.rackLocation.toLowerCase().includes(options.rackFilter.toLowerCase())
      ) {
        continue;
      }
      if (options?.statusFilter && options.statusFilter !== 'All' && copy.status !== options.statusFilter) {
        continue;
      }
      flat.push({
        acquiredDate: acq,
        accessionNo: copy.accessionNo,
        book,
        status: copy.status,
        condition: copy.condition,
        rackLocation: copy.rackLocation || book.rackShelf,
        notes: copy.notes,
      });
    }
  }

  flat.sort(
    (a, b) =>
      a.accessionNo.localeCompare(b.accessionNo, undefined, { numeric: true }) ||
      a.acquiredDate.localeCompare(b.acquiredDate)
  );

  return flat.map((item, idx) => ({
    srNo: idx + 1,
    acquiredDate: item.acquiredDate,
    accessionNo: item.accessionNo,
    authorTitle: `${item.book.author} — ${item.book.title}`,
    publisherYear: [item.book.publisher,item.book.publishYear==null ? '' : `(${item.book.publishYear})`].filter(Boolean).join(' '),
    pages: item.book.pages,
    callRack: `${item.book.callNumber} · ${item.rackLocation}`,
    sourceBill: item.book.isbn ? `ISBN ${item.book.isbn}` : '',
    cost: item.book.price == null ? null : Number(item.book.price),
    statusRemark: `${item.status} / ${item.condition}${item.notes ? ` · ${item.notes}` : ''}`,
  }));
}

export function exportAccessionRegisterCsv(rows: AccessionRegisterRow[]): void {
  exportCsvFile(
    `School-World-Accession-Register-${TODAY_ISO}.csv`,
    [
      'Sr No',
      'Date Acquired',
      'Accession No',
      'Author & Title',
      'Publisher & Year',
      'Pages',
      'Call No & Rack',
      'Bill / ISBN Source',
      'Cost (INR)',
      'Status / Remarks',
    ],
    rows.map((r) => [
      r.srNo,
      r.acquiredDate,
      r.accessionNo,
      r.authorTitle,
      r.publisherYear,
      r.pages,
      r.callRack,
      r.sourceBill,
      r.cost == null ? '—' : r.cost.toFixed(2),
      r.statusRemark,
    ])
  );
}

export function exportAccessionRegisterPdf(
  books: Book[],
  settings: LibrarySettings,
  options?: { fromDate?: string; toDate?: string; rackFilter?: string; statusFilter?: string }
): number {
  const rows = buildAccessionRegisterRows(books, options);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 10;

  const cols = [
    { label: 'Sr.', width: 10 },
    { label: 'Date', width: 22 },
    { label: 'Acc. No.', width: 23 },
    { label: 'Author & Book Title', width: 65 },
    { label: 'Publisher (Year)', width: 38 },
    { label: 'Pages', width: 13 },
    { label: 'Call No. / Rack', width: 34 },
    { label: 'Source / ISBN', width: 29 },
    { label: 'Cost (Rs.)', width: 19 },
    { label: 'Status / Sign', width: 24 },
  ];

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(30, 41, 120);
    doc.rect(margin, 8, pageWidth - margin * 2, 16, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${settings.libraryName} — Official Hardbound Accession Register`, margin + 4, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `Branch: ${settings.branchCode} | Academic Term: ${settings.academicTerm} | Audit Print Date: ${formatShortDate(TODAY_ISO)} | Total Accessioned Copies: ${rows.length}`,
      margin + 4,
      20.5
    );
    doc.text(`Page ${pageNum}`, pageWidth - margin - 18, 15);

    // Column Header Row
    let x = margin;
    const yHead = 27;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.rect(margin, yHead, pageWidth - margin * 2, 8, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    for (const c of cols) {
      doc.text(c.label, x + 1.5, yHead + 5.2);
      doc.line(x, yHead, x, yHead + 8);
      x += c.width;
    }
    doc.line(x, yHead, x, yHead + 8);
  };

  let pageNum = 1;
  drawHeader(pageNum);
  let y = 35;

  const totalCost = rows.some(r=>r.cost==null) ? null : rows.reduce((sum,r)=>sum+Number(r.cost),0);

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text('No book copies match the selected Accession Register filters.', margin + 4, y + 10);
  }

  for (const r of rows) {
    const titleLines = doc.splitTextToSize(r.authorTitle, cols[3].width - 3);
    const pubLines = doc.splitTextToSize(r.publisherYear, cols[4].width - 3);
    const rackLines = doc.splitTextToSize(r.callRack, cols[6].width - 3);
    const statusLines = doc.splitTextToSize(r.statusRemark, cols[9].width - 3);
    const lineCount = Math.max(titleLines.length, pubLines.length, rackLines.length, statusLines.length, 1);
    const rowHeight = Math.max(7.5, lineCount * 3.8 + 3);

    if (y + rowHeight > pageHeight - 18) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Librarian Signature: ____________________', margin, pageHeight - 8);
      doc.text('Principal / Audit Officer Signature: ____________________', pageWidth - 95, pageHeight - 8);
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 35;
    }

    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, pageWidth - margin * 2, rowHeight);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);

    const cells: string[] = [
      String(r.srNo),
      r.acquiredDate,
      r.accessionNo,
      '',
      '',
      r.pages == null ? '—' : String(r.pages),
      '',
      doc.splitTextToSize(r.sourceBill, cols[7].width - 3)[0] || '',
      r.cost == null ? '—' : r.cost.toFixed(2),
      '',
    ];

    let x = margin;
    cols.forEach((c, idx) => {
      doc.line(x, y, x, y + rowHeight);
      if (idx === 3) {
        doc.text(titleLines, x + 1.5, y + 4.2);
      } else if (idx === 4) {
        doc.text(pubLines, x + 1.5, y + 4.2);
      } else if (idx === 6) {
        doc.text(rackLines, x + 1.5, y + 4.2);
      } else if (idx === 9) {
        doc.text(statusLines, x + 1.5, y + 4.2);
      } else {
        doc.text(cells[idx], x + 1.5, y + 4.5);
      }
      x += c.width;
    });
    doc.line(x, y, x, y + rowHeight);

    y += rowHeight;
  }

  // Final Audit Summary Footer
  if (y + 14 > pageHeight - 10) {
    doc.addPage();
    pageNum += 1;
    drawHeader(pageNum);
    y = 35;
  }
  doc.setFillColor(238, 242, 255);
  doc.rect(margin, y + 2, pageWidth - margin * 2, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 120);
  doc.text(
    `Register Summary: ${rows.length} Verified Accession Entries | Cumulative Stock Valuation: Rs. ${totalCost==null ? '—' : totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    margin + 4,
    y + 8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Librarian Signature: ____________________', margin, pageHeight - 8);
  doc.text('Principal / Govt Audit Officer: ____________________', pageWidth - 95, pageHeight - 8);

  doc.save(`School-World-Accession-Register-${TODAY_ISO}.pdf`);
  return rows.length;
}
