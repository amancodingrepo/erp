import { Book, TODAY_ISO } from '../types';

export interface ParsedMarcRecord {
  isbn: string;
  title: string;
  subtitle?: string;
  author: string;
  publisher: string;
  publishYear: number | null;
  edition: string;
  category: string;
  language: string;
  callNumber: string;
  rackShelf: string;
  pages: number | null;
  price: number | null;
  description?: string;
}

const US = '\x1f';
const FT = '\x1e';
const RT = '\x1d';

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportBooksToMarcXml(books: Book[], libraryName = ''): string {
  const records = books.map((b) => {
    const subfields: string[] = [];
    const addDf = (tag: string, fields: Array<[string, string]>) => {
      const sfs = fields
        .filter(([, v]) => v && String(v).trim().length > 0)
        .map(([code, v]) => `      <subfield code="${code}">${xmlEscape(String(v).trim())}</subfield>`)
        .join('\n');
      if (sfs) {
        subfields.push(`    <datafield tag="${tag}" ind1=" " ind2=" ">\n${sfs}\n    </datafield>`);
      }
    };

    addDf('020', [
      ['a', b.isbn],
      ['c', b.price != null ? `INR ${b.price}` : ''],
    ]);
    addDf('041', [['a', b.language || '']]);
    addDf('082', [['a', b.callNumber || '']]);
    addDf('100', [['a', b.author || '']]);
    addDf('245', [
      ['a', b.title],
      ['b', b.subtitle || ''],
    ]);
    addDf('250', [['a', b.edition || '']]);
    addDf('260', [
      ['b', b.publisher || ''],
      ['c', b.publishYear == null ? '' : String(b.publishYear)],
    ]);
    addDf('300', [['a', b.pages == null ? '' : `${b.pages} p.`]]);
    addDf('520', [['a', b.description || '']]);
    addDf('650', [['a', b.category || '']]);
    addDf('852', [
      ['b', libraryName],
      ['c', b.rackShelf || ''],
    ]);

    return `  <record>\n    <leader>00000nam a2200000 i 4500</leader>\n    <controlfield tag="001">SW-${b.id}</controlfield>\n${subfields.join('\n')}\n  </record>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n${records.join('\n')}\n</collection>\n`;
}

export function exportBooksToIso2709(books: Book[], libraryName = ''): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  for (const b of books) {
    const fields: Array<{ tag: string; data: string }> = [
      { tag: '001', data: `SW-${b.id}${FT}` },
      { tag: '020', data: `  ${US}a${b.isbn}${b.price != null ? `${US}cINR ${b.price}` : ''}${FT}` },
      { tag: '082', data: `  ${US}a${b.callNumber || ''}${FT}` },
      { tag: '100', data: `1 ${US}a${b.author || ''}${FT}` },
      { tag: '245', data: `10${US}a${b.title}${b.subtitle ? `${US}b${b.subtitle}` : ''}${FT}` },
      { tag: '250', data: `  ${US}a${b.edition || ''}${FT}` },
      { tag: '260', data: `  ${US}b${b.publisher || ''}${US}c${b.publishYear ?? ''}${FT}` },
      { tag: '300', data: `  ${US}a${b.pages ?? ''} p.${FT}` },
      { tag: '650', data: ` 0${US}a${b.category || ''}${FT}` },
      { tag: '852', data: `  ${US}b${libraryName}${US}c${b.rackShelf || ''}${FT}` },
    ];
    if (b.description) {
      fields.push({ tag: '520', data: `  ${US}a${b.description}${FT}` });
    }

    const encodedFields = fields.map((f) => ({
      tag: f.tag,
      bytes: encoder.encode(f.data),
    }));

    let directory = '';
    let offset = 0;
    for (const ef of encodedFields) {
      directory += ef.tag.padEnd(3, '0').slice(0, 3);
      directory += String(ef.bytes.length).padStart(4, '0').slice(-4);
      directory += String(offset).padStart(5, '0').slice(-5);
      offset += ef.bytes.length;
    }
    const dirBytes = encoder.encode(directory + FT);
    const baseAddress = 24 + dirBytes.length;
    const totalLength = baseAddress + offset + 1;
    if(totalLength > 99999 || encodedFields.some(f=>f.bytes.length>9999)) throw new Error('MARC record exceeds ISO 2709 size limits.');
    const leader = String(totalLength).padStart(5, '0') + 'nam a22' + String(baseAddress).padStart(5, '0') + ' i 4500';
    const leaderBytes = encoder.encode(leader.slice(0, 24));
    const rec = new Uint8Array(totalLength);
    rec.set(leaderBytes, 0);
    rec.set(dirBytes, 24);
    let pos = baseAddress;
    for (const ef of encodedFields) {
      rec.set(ef.bytes, pos);
      pos += ef.bytes.length;
    }
    rec[totalLength - 1] = 0x1d;
    chunks.push(rec);
  }

  const totalBytes = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalBytes);
  let ptr = 0;
  for (const c of chunks) {
    out.set(c, ptr);
    ptr += c.length;
  }
  return out;
}

function parseMarcFieldList(
  fields: Array<{ tag: string; subfields: Array<{ code: string; value: string }> }>,
  defaultRack: string
): ParsedMarcRecord | null {
  const getSub = (tags: string[], code: string): string => {
    for (const t of tags) {
      const f = fields.find((x) => x.tag === t);
      const sf = f?.subfields.find((s) => s.code === code);
      if (sf?.value) return sf.value.trim();
    }
    return '';
  };

  const titleRaw = getSub(['245'], 'a').replace(/\s*[:/]\s*$/, '');
  if (!titleRaw) return null;

  const subtitle = getSub(['245'], 'b').replace(/\s*[:/]\s*$/, '') || undefined;
  const isbn =
    getSub(['020'], 'a').split(/[ (]/)[0].replace(/[^0-9Xx-]/g, '');
  const author = (getSub(['100', '700', '110'], 'a') || '').replace(/,\s*$/, '');
  const publisher =
    (getSub(['260', '264'], 'b') || '').replace(/[,;:]$/, '').trim();
  const yrStr = getSub(['260', '264'], 'c');
  const yrMatch = yrStr.match(/\b(19|20)\d{2}\b/);
  const publishYear = yrMatch ? Number(yrMatch[0]) : null;
  const edition = getSub(['250'], 'a') || '';
  const callNumber =
    [getSub(['082', '050'], 'a'), getSub(['082', '050'], 'b')].filter(Boolean).join(' ') ||
    '000 GEN';
  const pagesMatch = getSub(['300'], 'a').match(/\d+/);
  const pages = pagesMatch ? Number(pagesMatch[0]) : null;
  const priceMatch = getSub(['020'], 'c').match(/[\d.]+/);
  const price = priceMatch ? Number(priceMatch[0]) : null;
  const category = (getSub(['650'], 'a') || '').replace(/\.$/, '');
  const language = getSub(['041'], 'a') || '';
  const rackShelf = getSub(['852'], 'c') || defaultRack;
  const description = getSub(['520'], 'a') || undefined;

  return {
    isbn,
    title: titleRaw,
    subtitle,
    author,
    publisher,
    publishYear,
    edition,
    category,
    language,
    callNumber,
    rackShelf,
    pages,
    price,
    description,
  };
}

export function parseMarcXml(xmlText: string, defaultRack = ''): ParsedMarcRecord[] {
  if (new TextEncoder().encode(xmlText).length > 1024 * 1024) throw new Error('MARC file must be 1 MB or smaller.');
  if (/<!DOCTYPE|<!ENTITY/i.test(xmlText)) throw new Error('MARC XML entities are not supported.');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Malformed MARC XML file.');
  const records = Array.from(doc.getElementsByTagNameNS('*', 'record'));
  if (records.length > 500) throw new Error('Import up to 500 MARC records at a time.');
  const fallbackRecords = records.length > 0 ? records : Array.from(doc.getElementsByTagName('record'));
  const results: ParsedMarcRecord[] = [];

  for (const rec of fallbackRecords) {
    const dfs = Array.from(rec.children).filter((el) => el.localName === 'datafield');
    const fields = dfs.map((df) => ({
      tag: df.getAttribute('tag') || '',
      subfields: Array.from(df.children)
        .filter((sf) => sf.localName === 'subfield')
        .map((sf) => ({
          code: sf.getAttribute('code') || '',
          value: sf.textContent || '',
        })),
    }));
    const parsed = parseMarcFieldList(fields, defaultRack);
    if (parsed) results.push(parsed);
  }
  return results;
}

export function parseIso2709Bytes(bytes: Uint8Array, defaultRack = ''): ParsedMarcRecord[] {
  if (bytes.length > 1024 * 1024) throw new Error('MARC file must be 1 MB or smaller.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const results: ParsedMarcRecord[] = [];
  let start = 0;

  while (start < bytes.length) {
    if(results.length >= 500) throw new Error('Import up to 500 MARC records at a time.');
    const rtIndex = bytes.indexOf(0x1d, start);
    const end = rtIndex >= 0 ? rtIndex + 1 : bytes.length;
    const slice = bytes.slice(start, end);
    start = end;
    if (slice.length < 25 || !/^\d{5}$/.test(decoder.decode(slice.slice(0,5))) || Number(decoder.decode(slice.slice(0,5)))!==slice.length || slice[slice.length-1]!==0x1d) throw new Error('Incomplete or invalid MARC record.');

    const leaderStr = decoder.decode(slice.slice(0, 24));
    const baseAddr = Number(leaderStr.slice(12, 17));
    if (!Number.isInteger(baseAddr) || baseAddr < 25 || baseAddr >= slice.length || slice[baseAddr-1]!==0x1e || (baseAddr-25)%12!==0) throw new Error('Invalid MARC directory.');

    const dirRaw = decoder.decode(slice.slice(24, baseAddr - 1));
    const fields: Array<{ tag: string; subfields: Array<{ code: string; value: string }> }> = [];

    for (let i = 0; i + 12 <= dirRaw.length; i += 12) {
      const tag = dirRaw.slice(i, i + 3);
      const len = Number(dirRaw.slice(i + 3, i + 7));
      const offset = Number(dirRaw.slice(i + 7, i + 12));
      if (!Number.isInteger(len) || !Number.isInteger(offset) || len<1 || offset<0 || baseAddr+offset+len>=slice.length || slice[baseAddr+offset+len-1]!==0x1e) throw new Error('Invalid MARC field bounds.');
      const fieldBytes = slice.slice(baseAddr + offset, baseAddr + offset + len);
      const fieldStr = decoder.decode(fieldBytes).replace(/\x1e/g, '');
      if (tag.startsWith('00')) continue;
      const parts = fieldStr.split(US);
      const subfields = parts.slice(1).map((p) => ({
        code: p.slice(0, 1),
        value: p.slice(1),
      }));
      fields.push({ tag, subfields });
    }

    const parsed = parseMarcFieldList(fields, defaultRack);
    if (parsed) results.push(parsed);
  }

  return results;
}
