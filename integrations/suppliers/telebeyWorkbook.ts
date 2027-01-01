/**
 * Pure TypeScript, zero-dependency 10-sheet Excel (.xlsx / OOXML) parser & generator
 * for the official TELEBEY PRODUCT IMPORT TEMPLATE v1.0:
 *   1) Instructions  2) Products  3) Variants  4) Images  5) Specifications
 *   6) Pricing       7) Inventory 8) Categories 9) Brands  10) Suppliers
 */

import { deflateRawSync, inflateRawSync } from 'node:zlib';

export interface WorkbookRow {
  [header: string]: string;
}

export interface TelebeyWorkbookData {
  brands: WorkbookRow[];
  categories: WorkbookRow[];
  products: WorkbookRow[];
  variants: WorkbookRow[];
  images: WorkbookRow[];
  specifications: WorkbookRow[];
  pricing: WorkbookRow[];
  inventory: WorkbookRow[];
  suppliers: WorkbookRow[];
  skippedExamples: number;
}

// ─── Minimal Standards-Compliant ZIP Reader & Writer (CRC32 + DEFLATE) ───────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readZipEntries(data: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // Locate End of Central Directory (0x06054b50)
  let eocd = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid .xlsx file: ZIP end-of-central-directory record not found.');

  const totalEntries = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  const dec = new TextDecoder('utf-8');

  let ptr = cdOffset;
  for (let n = 0; n < totalEntries; n++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = dec.decode(data.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = data.subarray(dataStart, dataStart + compSize);
    if (method === 0) {
      out.set(name, raw);
    } else if (method === 8) {
      out.set(name, new Uint8Array(inflateRawSync(raw)));
    }
  }
  return out;
}

function writeZipEntries(entries: Array<{ name: string; content: string | Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const raw = typeof entry.content === 'string' ? enc.encode(entry.content) : entry.content;
    const comp = new Uint8Array(deflateRawSync(raw));
    const crc = crc32(raw);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 8, true); // DEFLATE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, comp);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + comp.length;
  }

  const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const totalSize = offset + cdSize + 22;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    result.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    result.set(p, pos);
    pos += p.length;
  }
  result.set(eocd, pos);
  return result;
}

// ─── XML Helpers ─────────────────────────────────────────────────────────────

function xmlEscape(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlUnescape(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function colIndexToLetters(idx: number): string {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const body = m[1] || '';
    const texts: string[] = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(body)) !== null) {
      texts.push(xmlUnescape(tm[1] || ''));
    }
    strings.push(texts.join(''));
  }
  return strings;
}

function parseSheetXml(xml: string, sharedStrings: string[]): WorkbookRow[] {
  const matrix: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowBody = rm[1] || '';
    const cells: string[] = [];
    const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(rowBody)) !== null) {
      const attrs = cm[1] || '';
      const inner = cm[2] || '';
      const refM = /\br="([A-Z]+)\d+"/i.exec(attrs);
      const colIdx = refM ? colLettersToIndex(refM[1]!.toUpperCase()) : cells.length;
      const typeM = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeM ? typeM[1] : '';

      let val = '';
      if (cellType === 'inlineStr') {
        const ts: string[] = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(inner)) !== null) ts.push(xmlUnescape(tm[1] || ''));
        val = ts.join('');
      } else {
        const vM = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const rawVal = vM ? xmlUnescape(vM[1] || '') : '';
        if (cellType === 's') {
          val = sharedStrings[Number(rawVal)] ?? '';
        } else if (cellType === 'b') {
          val = rawVal === '1' ? 'true' : 'false';
        } else {
          val = rawVal;
        }
      }
      cells[colIdx] = val.trim();
    }
    if (cells.some((c) => c && c.trim() !== '')) {
      matrix.push(cells);
    }
  }
  if (matrix.length < 2) return [];
  const headers = matrix[0]!.map((h) => String(h || '').trim().toLowerCase());
  const rows: WorkbookRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i]!;
    const obj: WorkbookRow = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const val = String(r[c] ?? '').trim();
      obj[key] = val;
      if (val) hasValue = true;
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

function isPlaceholderRow(row: WorkbookRow): boolean {
  const vals = Object.values(row).join(' ').toLowerCase();
  return (
    vals.includes('example-product-') ||
    vals.includes('example-variant-') ||
    vals.includes('example-image-') ||
    vals.includes('example-mpn') ||
    vals.includes('do_not_use_as_gtin') ||
    vals.includes('replace_with_source') ||
    vals.includes('replace-with-authorized-image') ||
    vals.includes('manual_example') ||
    vals.includes('example supplier')
  );
}

/** Parses an uploaded 10-sheet TELEBEY PRODUCT IMPORT TEMPLATE .xlsx workbook. */
export function parseTelebeyWorkbookXlsx(buffer: Uint8Array): TelebeyWorkbookData {
  const entries = readZipEntries(buffer);
  const dec = new TextDecoder('utf-8');

  const wbXml = entries.get('xl/workbook.xml') ? dec.decode(entries.get('xl/workbook.xml')!) : '';
  const relsXml = entries.get('xl/_rels/workbook.xml.rels') ? dec.decode(entries.get('xl/_rels/workbook.xml.rels')!) : '';
  const ssXml = entries.get('xl/sharedStrings.xml') ? dec.decode(entries.get('xl/sharedStrings.xml')!) : '';
  if (!wbXml) throw new Error('Invalid .xlsx workbook: missing xl/workbook.xml.');

  const sharedStrings = ssXml ? parseSharedStrings(ssXml) : [];
  const relMap = new Map<string, string>();
  const relRe = /<Relationship\b([^>]+)\/?>/g;
  let relM: RegExpExecArray | null;
  while ((relM = relRe.exec(relsXml)) !== null) {
    const attrs = relM[1] || '';
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) {
      const normalized = target.startsWith('/') ? target.slice(1) : target.startsWith('xl/') ? target : `xl/${target}`;
      relMap.set(id, normalized);
    }
  }

  const sheetsByName = new Map<string, WorkbookRow[]>();
  const sheetRe = /<sheet\b([^>]+)\/?>/g;
  let sm: RegExpExecArray | null;
  while ((sm = sheetRe.exec(wbXml)) !== null) {
    const attrs = sm[1] || '';
    const name = xmlUnescape(/\bname="([^"]+)"/.exec(attrs)?.[1] || '').trim().toLowerCase();
    const rId = /\br:id="([^"]+)"/.exec(attrs)?.[1] || '';
    const target = relMap.get(rId);
    if (!name || !target) continue;
    const bytes = entries.get(target);
    if (!bytes) continue;
    sheetsByName.set(name, parseSheetXml(dec.decode(bytes), sharedStrings));
  }

  let skippedExamples = 0;
  const take = (sheetName: string): WorkbookRow[] => {
    const raw = sheetsByName.get(sheetName) ?? [];
    const out: WorkbookRow[] = [];
    for (const r of raw) {
      if (isPlaceholderRow(r)) {
        skippedExamples += 1;
        continue;
      }
      out.push(r);
    }
    return out;
  };

  return {
    brands: take('brands'),
    categories: take('categories'),
    products: take('products'),
    variants: take('variants'),
    images: take('images'),
    specifications: take('specifications'),
    pricing: take('pricing'),
    inventory: take('inventory'),
    suppliers: take('suppliers'),
    skippedExamples
  };
}

// ─── Standards-Compliant 10-Sheet .xlsx Generator ────────────────────────────

export interface ExportSheetDef {
  name: string;
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

function buildWorksheetXml(sheet: ExportSheetDef): string {
  const allRows: Array<Array<string | number | boolean | null | undefined>> = [sheet.headers, ...sheet.rows];
  const lastCol = colIndexToLetters(Math.max(0, sheet.headers.length - 1));
  const rowXmls: string[] = [];

  for (let rIdx = 0; rIdx < allRows.length; rIdx++) {
    const rowNum = rIdx + 1;
    const cells = allRows[rIdx]!;
    const cellXmls: string[] = [];
    for (let cIdx = 0; cIdx < cells.length; cIdx++) {
      const ref = `${colIndexToLetters(cIdx)}${rowNum}`;
      const style = rowNum === 1 ? ' s="1"' : '';
      const raw = cells[cIdx];
      if (raw === null || raw === undefined || raw === '') continue;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        cellXmls.push(`<c r="${ref}"${style}><v>${raw}</v></c>`);
      } else if (typeof raw === 'boolean') {
        cellXmls.push(`<c r="${ref}" t="inlineStr"${style}><is><t>${raw ? 'true' : 'false'}</t></is></c>`);
      } else {
        cellXmls.push(`<c r="${ref}" t="inlineStr"${style}><is><t>${xmlEscape(String(raw))}</t></is></c>`);
      }
    }
    rowXmls.push(`<row r="${rowNum}">${cellXmls.join('')}</row>`);
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetData>${rowXmls.join('')}</sheetData>
  <autoFilter ref="A1:${lastCol}${Math.max(1, allRows.length)}"/>
</worksheet>`;
}

export function buildTelebeyWorkbookXlsx(sheets: ExportSheetDef[]): Uint8Array {
  const entries: Array<{ name: string; content: string }> = [];

  const overrides = sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('');

  entries.push({
    name: '[Content_Types].xml',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${overrides}
</Types>`
  });

  entries.push({
    name: '_rels/.rels',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  });

  const sheetTags = sheets
    .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  entries.push({
    name: 'xl/workbook.xml',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags}</sheets>
</workbook>`
  });

  const relTags = sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('');
  entries.push({
    name: 'xl/_rels/workbook.xml.rels',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relTags}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  });

  // Navy header style (#163A5F with white bold text matching Telebey template)
  entries.push({
    name: 'xl/styles.xml',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF163A5F"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`
  });

  sheets.forEach((s, i) => {
    entries.push({ name: `xl/worksheets/sheet${i + 1}.xml`, content: buildWorksheetXml(s) });
  });

  return writeZipEntries(entries);
}
