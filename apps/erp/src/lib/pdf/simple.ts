import { HttpError } from "@/lib/errors";

function pdfEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** WinAnsi can draw ASCII and the Latin-1 supplement. It cannot draw Devanagari. */
export function isWinAnsi(value: string) {
  for (const char of value) {
    const code = char.codePointAt(0)!;
    if (code === 9 || code === 10 || code === 13) continue;
    if (code >= 32 && code <= 126) continue;
    if (code >= 160 && code <= 255) continue;
    return false;
  }
  return true;
}

function assemblePdf(objects: Array<string | Uint8Array>): Uint8Array {
  const header = Buffer.from("%PDF-1.4\n", "utf8");
  const parts: Buffer[] = [header];
  const xref: number[] = [0];
  let size = header.length;
  for (const obj of objects) {
    xref.push(size);
    const buf = typeof obj === "string"
      ? Buffer.from(`${obj}\n`, "utf8")
      : Buffer.concat([Buffer.from(obj), Buffer.from("\n")]);
    parts.push(buf);
    size += buf.length;
  }
  const xrefTable = `xref\n0 ${xref.length}\n${xref
    .map((n, i) =>
      i === 0 ? "0000000000 65535 f \n" : `${String(n).padStart(10, "0")} 00000 n \n`,
    )
    .join("")}`;
  const trailer = `trailer << /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF`;
  return new Uint8Array(Buffer.concat([...parts, Buffer.from(xrefTable + trailer, "utf8")]));
}

export function buildSimplePdf(lines: string[]): Uint8Array {
  const rows = lines.filter(Boolean);
  const content = rows
    .map((line, i) => `BT /F1 12 Tf 50 ${760 - i * 20} Td (${pdfEscape(line)}) Tj ET`)
    .join("\n");
  return assemblePdf([
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ]);
}

export function buildPagedPdf(lines: string[]): Uint8Array {
  const fontSize = 9;
  const lineHeight = 14;
  const top = 806;
  const perPage = Math.max(1, Math.floor((top - 40) / lineHeight));
  const rows = lines.length ? lines : [""];
  const pageStreams: string[] = [];
  for (let i = 0; i < rows.length; i += perPage) {
    const chunk = rows.slice(i, i + perPage);
    pageStreams.push(
      chunk
        .map(
          (line, n) =>
            `BT /F1 ${fontSize} Tf 36 ${top - n * lineHeight} Td (${pdfEscape(line.slice(0, 140))}) Tj ET`,
        )
        .join("\n"),
    );
  }
  const n = pageStreams.length;
  const fontObj = 3 + 2 * n;
  const kids = pageStreams.map((_, i) => `${3 + 2 * i} 0 R`).join(" ");
  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    `2 0 obj << /Type /Pages /Kids [${kids}] /Count ${n} >> endobj`,
  ];
  for (let i = 0; i < n; i++) {
    const pageNo = 3 + 2 * i;
    const contentNo = pageNo + 1;
    const content = pageStreams[i];
    objects.push(
      `${pageNo} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentNo} 0 R /Resources << /Font << /F1 ${fontObj} 0 R >> >> >> endobj`,
    );
    objects.push(
      `${contentNo} 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    );
  }
  objects.push(
    `${fontObj} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj`,
  );
  return assemblePdf(objects);
}

export type ReportPdfLogo = {
  width: number;
  height: number;
  filter: "DCTDecode" | "FlateDecode";
  data: Uint8Array;
};

function fitLogo(width: number, height: number, maxW: number, maxH: number) {
  const scale = Math.min(maxW / width, maxH / height);
  return {
    w: Math.max(1, Math.round(width * scale)),
    h: Math.max(1, Math.round(height * scale)),
  };
}

function imageObject(objNum: number, logo: ReportPdfLogo) {
  const dict = `${objNum} 0 obj << /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${logo.filter} /Length ${logo.data.length} >> stream\n`;
  return Buffer.concat([
    Buffer.from(dict, "utf8"),
    Buffer.from(logo.data),
    Buffer.from("\nendstream endobj", "utf8"),
  ]);
}

/** Table pages. A logo, when present, is the school's own image bytes. */
export function buildReportPdf(input: {
  lines: string[];
  logo?: ReportPdfLogo | null;
  footer?: string;
}): Uint8Array {
  const fontSize = 9;
  const lineHeight = 14;
  const top = 806;
  const logo = input.logo ?? null;
  const fitted = logo ? fitLogo(logo.width, logo.height, 72, 48) : null;
  const firstTop = fitted ? top - fitted.h - 12 : top;
  const footer = input.footer ?? "";
  const rows = input.lines.length ? input.lines : [""];
  const firstCap = Math.max(1, Math.floor((firstTop - 40) / lineHeight));
  const restCap = Math.max(1, Math.floor((top - 40) / lineHeight));
  const chunks: string[][] = [rows.slice(0, firstCap)];
  for (let i = firstCap; i < rows.length; i += restCap) {
    chunks.push(rows.slice(i, i + restCap));
  }
  const n = chunks.length;
  const imageObj = logo && fitted ? 3 : 0;
  const firstPageObj = imageObj ? 4 : 3;
  const fontObj = firstPageObj + 2 * n;
  const kids = chunks.map((_, i) => `${firstPageObj + 2 * i} 0 R`).join(" ");
  const objects: Array<string | Uint8Array> = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    `2 0 obj << /Type /Pages /Kids [${kids}] /Count ${n} >> endobj`,
  ];
  if (logo && fitted && imageObj) objects.push(imageObject(imageObj, logo));
  chunks.forEach((chunk, i) => {
    const pageNo = firstPageObj + 2 * i;
    const contentNo = pageNo + 1;
    const y0 = i === 0 ? firstTop : top;
    const text = chunk
      .map(
        (line, lineNo) =>
          `BT /F1 ${fontSize} Tf 36 ${y0 - lineNo * lineHeight} Td (${pdfEscape(line.slice(0, 140))}) Tj ET`,
      )
      .join("\n");
    const footerLine = footer
      ? `\nBT /F1 ${fontSize} Tf 36 28 Td (${pdfEscape(`${i + 1}/${n}  ${footer}`.slice(0, 140))}) Tj ET`
      : "";
    const draw =
      i === 0 && fitted
        ? `q\n${fitted.w} 0 0 ${fitted.h} 36 ${top - fitted.h} cm\n/Im1 Do\nQ\n`
        : "";
    const content = draw + text + footerLine;
    const resources = logo
      ? `/Resources << /Font << /F1 ${fontObj} 0 R >> /XObject << /Im1 ${imageObj} 0 R >> >>`
      : `/Resources << /Font << /F1 ${fontObj} 0 R >> >>`;
    objects.push(
      `${pageNo} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentNo} 0 R ${resources} >> endobj`,
    );
    objects.push(
      `${contentNo} 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
    );
  });
  objects.push(
    `${fontObj} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj`,
  );
  return assemblePdf(objects);
}

/** Landscape A4 payslip. Helvetica and Times only. A logo, when present, sits on the left of each page. */
export function buildPayslipPdf(input: { lines: string[]; pages?: string[][]; logo?: ReportPdfLogo | null }): Uint8Array {
  const pages = input.pages?.length ? input.pages : [input.lines];
  const unsafe = pages.flat().find((line) => !isWinAnsi(line));
  if (unsafe) {
    throw new HttpError(422, "unsupported_unicode", "This payslip contains characters the PDF font cannot draw.");
  }
  const pageW = 842;
  const pageH = 595;
  const logo = input.logo ?? null;
  const fitted = logo ? fitLogo(logo.width, logo.height, 72, 48) : null;
  const textX = fitted ? 36 + fitted.w + 12 : 36;
  const titleY = pageH - 48;
  const n = pages.length;
  const imageObj = logo && fitted ? 3 : 0;
  const firstPage = imageObj ? 4 : 3;
  const helveticaObj = firstPage + 2 * n;
  const timesObj = helveticaObj + 1;
  const resources = logo && fitted
    ? `/Resources << /Font << /F1 ${helveticaObj} 0 R /F2 ${timesObj} 0 R >> /XObject << /Im1 ${imageObj} 0 R >> >>`
    : `/Resources << /Font << /F1 ${helveticaObj} 0 R /F2 ${timesObj} 0 R >> >>`;
  const kids = pages.map((_, index) => `${firstPage + 2 * index} 0 R`).join(" ");
  const objects: Array<string | Uint8Array> = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    `2 0 obj << /Type /Pages /Kids [${kids}] /Count ${n} >> endobj`,
  ];
  if (logo && fitted && imageObj) objects.push(imageObject(imageObj, logo));
  pages.forEach((pageLines, index) => {
    const rows = pageLines.length ? pageLines : ["Payslip"];
    const title = rows[0] ?? "Payslip";
    const body = rows.slice(1);
    const text = [
      `BT /F2 16 Tf ${textX} ${titleY} Td (${pdfEscape(title.slice(0, 80))}) Tj ET`,
      ...body.map(
        (line, lineNo) =>
          `BT /F1 11 Tf ${textX} ${titleY - 24 - lineNo * 16} Td (${pdfEscape(line.slice(0, 120))}) Tj ET`,
      ),
    ].join("\n");
    const draw = fitted ? `q\n${fitted.w} 0 0 ${fitted.h} 36 ${titleY - fitted.h + 12} cm\n/Im1 Do\nQ\n` : "";
    const content = draw + text;
    const pageObj = firstPage + 2 * index;
    const contentObj = pageObj + 1;
    objects.push(
      `${pageObj} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents ${contentObj} 0 R ${resources} >> endobj`,
      `${contentObj} 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
    );
  });
  objects.push(
    `${helveticaObj} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj`,
    `${timesObj} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >> endobj`,
  );
  return assemblePdf(objects);
}
