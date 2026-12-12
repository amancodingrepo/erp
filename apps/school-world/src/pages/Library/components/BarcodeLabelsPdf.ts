import { jsPDF } from 'jspdf';
import { encodeLibraryBarcode } from './LibraryBarcode';
import { Book, formatShortDate, LibrarySettings, Member } from '../types';

function safeText(str: string): string {
  return str
    .replace(/₹/g, 'Rs.')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/→/g, '->');
}

function drawStoredBarcode(doc: jsPDF, code: string, x: number, y: number, w: number, h: number) {
  const encoded=encodeLibraryBarcode(code);
  if(!encoded)throw new Error('A stored barcode contains unsupported Code 39 characters. Correct it before printing.');
  const scale=w/encoded.width;
  doc.setFillColor(15,23,42);
  for(const bar of encoded.bars)doc.rect(x+bar.x*scale,y,bar.width*scale,h,'F');
}
function fitText(doc:jsPDF,text:string,width:number){
  let value=safeText(text || '');
  if(doc.getTextWidth(value)<=width)return value;
  while(value.length && doc.getTextWidth(value+'...')>width)value=value.slice(0,-1);
  return value+'...';
}

export function exportBarcodeLabelsPdf(books: Book[], settings: LibrarySettings): number {
  const labels: Array<{
    title: string;
    callNumber: string;
    rackLocation: string;
    accessionNo: string;
    barcode: string;
  }> = [];

  books.forEach((b) => {
    b.copies.forEach((c) => {
      labels.push({
        title: b.title,
        callNumber: b.callNumber,
        rackLocation: c.rackLocation || b.rackShelf,
        accessionNo: c.accessionNo,
        barcode: c.barcode || c.accessionNo,
      });
    });
  });

  if (labels.length === 0) return 0;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 10;
  const marginY = 12;
  const cols = 3;
  const rows = 8;
  const gapX = 4;
  const gapY = 3;
  const cardW = (210 - marginX * 2 - gapX * (cols - 1)) / cols; // ~60.6mm
  const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows; // ~31.5mm
  const perPage = cols * rows;

  labels.forEach((lbl, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }
    const pageIdx = idx % perPage;
    const row = Math.floor(pageIdx / cols);
    const col = pageIdx % cols;
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(30, 41, 120);
    doc.text(safeText(settings.libraryName.slice(0, 32)), x + 2.5, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(51, 65, 85);
    doc.text(safeText(lbl.title.slice(0, 34)), x + 2.5, y + 8.5);

    drawStoredBarcode(doc, lbl.barcode, x + 3, y + 10.5, cardW - 6, 9.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(fitText(doc, `${lbl.accessionNo} | ${lbl.barcode}`, cardW-5), x + 2.5, y + 23.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(71, 85, 105);
    doc.text(
      safeText(`Call: ${lbl.callNumber} | ${lbl.rackLocation}`).slice(0, 36),
      x + 2.5,
      y + 28
    );
  });

  doc.save(`${settings.branchCode || 'Library'}-Barcode-Spine-Labels.pdf`);
  return labels.length;
}

export function exportNoDuesCertificatePdf(
  member: Member,
  settings: LibrarySettings,
  schoolName?: string,
  clearance?: {cleared:boolean;currentDate:string}
): void {
  if(!clearance?.cleared || !/^\d{4}-\d{2}-\d{2}$/.test(clearance.currentDate))throw new Error('Verify current library clearance on the server before downloading this certificate.');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const today = clearance.currentDate;

  doc.setDrawColor(30, 41, 120);
  doc.setLineWidth(1.2);
  doc.rect(14, 14, pageW - 28, 268);
  doc.setLineWidth(0.4);
  doc.rect(17, 17, pageW - 34, 262);

  doc.setFillColor(30, 41, 120);
  doc.rect(22, 24, pageW - 44, 26, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(fitText(doc, schoolName || settings.libraryName, pageW-52), pageW / 2, 35, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(219, 234, 254);
  doc.text(
    fitText(doc, `${settings.libraryName} | Branch: ${settings.branchCode} | Term: ${settings.academicTerm}`, pageW-52),
    pageW / 2,
    43,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('LIBRARY NO-DUES & CLEARANCE CERTIFICATE', pageW / 2, 72, { align: 'center' });

  doc.setDrawColor(22, 163, 74);
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(pageW / 2 - 42, 80, 84, 11, 2, 2, 'FD');
  doc.setFontSize(10.5);
  doc.setTextColor(21, 128, 61);
  doc.text('STATUS: CLEARED / ZERO DUES', pageW / 2, 87, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(30, 41, 59);
  const bodyLines = doc.splitTextToSize(
    safeText(
      `This is to certify that ${member.name} (Library Card No: ${member.cardNo}, Category: ${member.type}, Department: ${member.department}) has returned all library books, periodicals, and materials borrowed from ${settings.libraryName} and has Rs. 0.00 pending fines or replacement dues as of ${formatShortDate(today)}.`
    ),
    pageW - 56
  );
  doc.text(bodyLines, 28, 108);

  const infoY = 148;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(28, infoY, pageW - 56, 46, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(fitText(doc,`Member Name: ${member.name}`,pageW-68), 34, infoY + 11);
  doc.text(fitText(doc,`Member Card No: ${member.cardNo}`,pageW-68), 34, infoY + 20);
  doc.text(fitText(doc,`Department / Role: ${member.department} (${member.type})`,pageW-68), 34, infoY + 29);
  doc.text(`Certificate Date: ${formatShortDate(today)}`, 34, infoY + 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Member Signature', 34, 244);
  doc.line(34, 238, 86, 238);

  doc.text('Chief Librarian / Authorized Signatory', pageW - 92, 244);
  doc.line(pageW - 92, 238, pageW - 32, 238);

  doc.save(`No-Dues-${member.cardNo}.pdf`);
}
