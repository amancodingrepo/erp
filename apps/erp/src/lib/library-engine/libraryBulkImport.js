import {fail} from './libraryModel.js';

export const BULK_MAX_ROWS = 500;
export const BULK_MAX_COPIES = 1000;
const HEADERS = ['title','isbn','author','publisher','category','callNumber','rackShelf','edition','publishYear','pages','price','copies','language','isReferenceOnly','description'];
const aliases = {
 title:['title','booktitle','name'], isbn:['isbn','isbn13','isbn10'], author:['author','authors','writer'],
 publisher:['publisher','pub'], category:['category','subject','dept','genre'], callNumber:['callnumber','callno','ddc','classification'],
 rackShelf:['rackshelf','rack','shelf','location','shelfcode'], edition:['edition','ed'], publishYear:['publishyear','year'],
 pages:['pages','pagecount'], price:['price','cost','mrp','rate'], copies:['copies','copycount','quantity','qty'],
 language:['language','lang'], isReferenceOnly:['isreferenceonly','referenceonly','reference'], description:['description','notes','abstract']
};
const headerKey=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
export const canonicalIsbn=s=>String(s||'').replace(/[^0-9Xx]/g,'').toUpperCase();

// Strict RFC-style quoted CSV: embedded newlines/escaped quotes are supported;
// malformed quoting is rejected instead of silently changing record boundaries.
export function parseLibraryCsv(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>1024*1024)throw fail(400,'Upload a CSV no larger than 1 MB.');
 const text=raw.replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false,closed=false,line=1,startLine=1;
 const cell=()=>{row.push(field.trim());field='';closed=false;};
 const finish=()=>{cell();if(row.some(Boolean))rows.push({cells:row,rowNum:startLine});row=[];startLine=line+1;if(rows.length>BULK_MAX_ROWS+1)throw fail(400,'Import at most 500 CSV rows at once.');};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else{field+=ch;if(ch==='\n')line++;}continue;}
  if(ch==='"'){if(field.trim()||closed)throw fail(400,`Invalid CSV quote on line ${line}.`);quoted=true;field='';}
  else if(ch===',')cell();
  else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;finish();line++;}
  else if(closed&&!/\s/.test(ch))throw fail(400,`Unexpected text after CSV quote on line ${line}.`);
  else if(!closed)field+=ch;
 }
 if(quoted)throw fail(400,'CSV contains an unclosed quoted field.');
 if(field||row.length||closed){cell();if(row.some(Boolean))rows.push({cells:row,rowNum:startLine});}
 return rows;
}

export function buildBulkPreview(payload,books,shelves){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))throw fail(400,'Import details are required.');
 const {csv,defaultShelf='',duplicateMode}=payload;
 if(!['skip','add-copies'].includes(duplicateMode))throw fail(400,'Choose skip duplicates or add copies to an existing title.');
 if(typeof defaultShelf!=='string'||defaultShelf.length>10000||defaultShelf.includes('\0'))throw fail(400,'Invalid default shelf.');
 const shelfCodes=new Set(shelves.map(s=>s.shelfCode));
 if(defaultShelf&&!shelfCodes.has(defaultShelf))throw fail(400,'Default shelf is not saved in this school.');
 const matrix=parseLibraryCsv(csv);if(!matrix.length)return{rows:[],summary:{validNew:0,copyUpdates:0,skippedDup:0,invalid:0,totalCopies:0}};
 const normalized=matrix[0].cells.map(headerKey);
 const hasHeader=normalized.some(h=>['title','booktitle','isbn','author','authors'].includes(h));
 const columns=new Map();
 if(hasHeader){
  for(const [field,keys] of Object.entries(aliases)){
   const matches=normalized.map((h,i)=>keys.includes(h)?i:-1).filter(i=>i>=0);
   if(matches.length>1)throw fail(400,`CSV has more than one ${field} column.`);
   if(matches.length)columns.set(field,matches[0]);
  }
  for(const field of ['title','isbn','author','copies'])if(!columns.has(field))throw fail(400,`CSV header must contain ${field}.`);
 }else HEADERS.forEach((h,i)=>columns.set(h,i));
 const data=hasHeader?matrix.slice(1):matrix;
 if(data.length>BULK_MAX_ROWS)throw fail(400,'Import at most 500 CSV rows at once.');
 const existing=new Map(books.filter(b=>b.isbn).map(b=>[canonicalIsbn(b.isbn),b]));
 const rows=data.map(({cells,rowNum})=>{
  const row={rowNum};
  for(const field of HEADERS)row[field]=columns.has(field)?cells[columns.get(field)]||'':'';
  row.rackShelf=row.rackShelf||defaultShelf;
  const errors=[];
  if(!row.isbn||!canonicalIsbn(row.isbn))errors.push('Missing or invalid ISBN');
  if(row.rackShelf&&!shelfCodes.has(row.rackShelf))errors.push('Rack / shelf is not saved in this school');
  if(cells.length>(hasHeader?matrix[0].cells.length:HEADERS.length))errors.push('More values than CSV columns');
  for(const field of ['publishYear','pages','price','copies']){
   const raw=row[field];
   if(raw===''){row[field]=null;if(field==='copies')errors.push('Copies is required');continue;}
   if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)>(field==='price'?999999999999:2147483647)||(field!=='price'&&!/^\d+$/.test(raw))){errors.push(`Invalid ${field}`);row[field]=null;continue;}
   row[field]=Number(raw);
   if(field==='copies'&&(row[field]<1||row[field]>BULK_MAX_COPIES))errors.push('Copies must be between 1 and 1000');
  }
  const bool=row.isReferenceOnly.toLowerCase();
  if(bool==='')row.isReferenceOnly=null;
  else if(['true','yes','1'].includes(bool))row.isReferenceOnly=true;
  else if(['false','no','0'].includes(bool))row.isReferenceOnly=false;
  else{errors.push('Invalid isReferenceOnly: use true or false');row.isReferenceOnly=null;}
  for(const field of HEADERS.filter(f=>!['publishYear','pages','price','copies','isReferenceOnly'].includes(f))){if(row[field].length>10000||row[field].includes('\0'))errors.push(`Invalid ${field}`);}
  if(!row.title)errors.push('Title is required');
  if(!row.author)errors.push('Author is required');
  const duplicate=existing.get(canonicalIsbn(row.isbn));
  if(duplicate)row.duplicateBook={id:Number(duplicate.id),title:duplicate.title};
  if(errors.length)row.error=errors.join('; ');
  return row;
 });
 const seen=new Map();
 for(const row of rows){const key=canonicalIsbn(row.isbn);if(!key)continue;const prev=seen.get(key);if(prev){const msg=`Duplicate ISBN within CSV (lines ${prev.rowNum} and ${row.rowNum})`;prev.error=prev.error?prev.error+'; '+msg:msg;row.error=row.error?row.error+'; '+msg:msg;}else seen.set(key,row);}
 const summary={validNew:0,copyUpdates:0,skippedDup:0,invalid:0,totalCopies:0};
 for(const row of rows){if(row.error){summary.invalid++;continue;}if(row.duplicateBook&&duplicateMode==='skip'){summary.skippedDup++;continue;}if(row.duplicateBook)summary.copyUpdates++;else summary.validNew++;summary.totalCopies+=row.copies;}
 if(summary.totalCopies>BULK_MAX_COPIES)throw fail(400,'Import at most 1000 copies in one batch.');
 return{rows,summary};
}

export async function readBulkPreview(c,school,payload){
 const books=(await c.query('SELECT id,isbn,title FROM public.library_books WHERE school_id=$1 ORDER BY id',[school])).rows;
 const shelves=(await c.query('SELECT shelf_code AS "shelfCode" FROM public.library_shelves WHERE school_id=$1 ORDER BY id',[school])).rows;
 return buildBulkPreview(payload,books,shelves);
}
