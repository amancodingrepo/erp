import {fail,values,snake} from './libraryModel.js';
import {hashPayload} from './libraryFinalCore.js';

const fields=['isbn','title','subtitle','author','publisher','publishYear','edition','category','language','callNumber','pages','price','description'];
const normalizedIsbn=value=>String(value||'').replace(/[^0-9Xx]/g,'').toUpperCase();
const cleanText=(v,max=10000)=>typeof v==='string'?v.trim().slice(0,max):'';
export function catalogMetadata(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw fail(400,'Invalid catalog record.');
 const out=Object.fromEntries(fields.map(f=>[f,cleanText(input[f])]));out.isbn=normalizedIsbn(input.isbn);if(input.isbn!==undefined&&input.isbn!==null&&String(input.isbn).trim()&&!/^[0-9Xx\s-]+$/.test(String(input.isbn)))throw fail(400,'Imported ISBN contains invalid characters.');
 if(out.isbn&&!/^(?:\d{9}[\dX]|\d{13})$/.test(out.isbn))throw fail(400,'Imported ISBN must contain 10 or 13 digits, or be blank.');
 for(const f of ['publishYear','pages','price']){const v=input[f];if(v===undefined||v===null||v===''){out[f]=null;continue;}if(typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>999999999999||f!=='price'&&!Number.isInteger(Number(v))||f==='price'&&Math.abs(Number(v)*100-Math.round(Number(v)*100))>0.00001)throw fail(400,'Invalid catalog '+f);out[f]=Number(v);}
 if(!out.title)throw fail(400,'Catalog title is required.');return out;
}
export async function stageCatalogRecords(c,s,records,source){
 if(!Array.isArray(records)||!records.length||records.length>500)throw fail(400,'Import 1–500 actual catalog records.');
 const staged=[];for(const input of records){const record=catalogMetadata(input),fingerprint=hashPayload(record),cols=fields.map(snake),params=[s,source,fingerprint,...fields.map(f=>record[f])];
  const row=(await c.query(`INSERT INTO public.library_catalog_staging(school_id,source,fingerprint,${cols.join(',')}) VALUES(${params.map((_,i)=>'$'+(i+1)).join(',')}) ON CONFLICT(school_id,fingerprint) DO UPDATE SET source=EXCLUDED.source RETURNING id`,params)).rows[0];staged.push({...record,stagingId:Number(row.id)});
 }
 return staged;
}
export async function previewCatalogImport(c,s,p){
 const records=await stageCatalogRecords(c,s,p.records,'User MARC import');let ready=0;const seen=new Set();const rows=[];
 if(p.defaultShelf&&!(await c.query('SELECT 1 FROM public.library_shelves WHERE school_id=$1 AND shelf_code=$2',[s,p.defaultShelf])).rowCount)throw fail(400,'Choose a saved shelf in this school.');
 for(const [index,r] of records.entries()){const key=r.isbn||r.title.toLowerCase()+'\0'+r.author.toLowerCase(),duplicate=(await c.query(`SELECT id FROM public.library_books WHERE school_id=$1 AND (($2<>'' AND upper(regexp_replace(isbn,'[^0-9Xx]','','g'))=$2) OR ($2='' AND lower(title)=lower($3) AND lower(author)=lower($4)))`,[s,r.isbn,r.title,r.author])).rows[0];const error=!r.author?'Complete the actual author before adding this title.':seen.has(key)?'Duplicate title within this file.':duplicate?'This title already exists; use its existing catalog record.':null;seen.add(key);if(!error)ready++;rows.push({...r,rowNum:index+1,error,duplicateBookId:duplicate?Number(duplicate.id):undefined});}
 return{records:rows,summary:{total:rows.length,valid:ready,invalid:rows.length-ready}};
}
export async function importCatalogRecords(c,s,p,today,insert){
 const preview=await previewCatalogImport(c,s,p);if(preview.summary.invalid)throw fail(400,preview.records.filter(r=>r.error).map(r=>'Row '+r.rowNum+': '+r.error).slice(0,5).join(' | '));
 const imported=[];for(const r of preview.records){const b=await insert('books',{...r,rackShelf:p.defaultShelf||'',isReferenceOnly:false,addedDate:today});imported.push(Number(b.id));}
 return{message:'Imported '+imported.length+' catalog title(s). Add actual physical copies separately.',importedBookIds:imported};
}
async function boundedFetch(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json, application/xml;q=0.8','User-Agent':'SchoolWorld-Library/1.0'},redirect:'error'});
 if(!response.ok)throw fail(502,'The catalog provider returned '+response.status+'.');const length=Number(response.headers.get('content-length')||0);if(length>3_000_000)throw fail(502,'Catalog response exceeded the allowed size.');const reader=response.body.getReader();let bytes=0,chunks=[];for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>3_000_000){await reader.cancel();throw fail(502,'Catalog response exceeded the allowed size.');}chunks.push(part.value);}return Buffer.concat(chunks).toString('utf8');
}
export async function lookupIsbn(c,s,isbn){
 const clean=normalizedIsbn(isbn);if(!/^(?:\d{9}[\dX]|\d{13})$/.test(clean))throw fail(400,'Enter a 10-digit or 13-digit ISBN.');
 const data=JSON.parse(await boundedFetch('https://openlibrary.org/api/books?bibkeys=ISBN:'+encodeURIComponent(clean)+'&jscmd=data&format=json')),book=data['ISBN:'+clean];if(!book?.title)throw fail(404,'No real catalog metadata was found for this ISBN.');
 const yearMatch=String(book.publish_date||'').match(/\b(1[0-9]{3}|20[0-9]{2}|21[0-9]{2})\b/),record={isbn:clean,title:book.title,subtitle:book.subtitle||'',author:(book.authors||[]).map(a=>a.name).filter(Boolean).join(', '),publisher:(book.publishers||[]).map(p=>p.name).filter(Boolean).join(', '),publishYear:yearMatch?Number(yearMatch[1]):null,pages:Number.isInteger(book.number_of_pages)?book.number_of_pages:null,price:null,category:(book.subjects||[])[0]?.name||'',callNumber:(book.classifications?.dewey_decimal_class||[])[0]||'',description:typeof book.notes==='string'?book.notes:''};
 const staged=await stageCatalogRecords(c,s,[record],'Open Library');return{metadata:staged[0],source:'Open Library'};
}
const decodeXML=s=>s.replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export function parseSruMetadata(xml){
 if(typeof xml!=='string'||xml.length>3_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw fail(502,'Unsafe or oversized catalog XML response.');
 const records=[];for(const match of xml.matchAll(/<(?:\w+:)?record\b[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)){const body=match[1];if(!/<(?:\w+:)?datafield\b/.test(body))continue;const tag=(number,codes)=>{const values=[];for(const f of body.matchAll(new RegExp('<(?:\\w+:)?datafield\\b[^>]*tag=["\']'+number+'["\'][^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?datafield>','g'))){for(const sub of f[1].matchAll(/<(?:\w+:)?subfield\b[^>]*code=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:\w+:)?subfield>/g))if(codes.includes(sub[1]))values.push(decodeXML(sub[2].replace(/<[^>]*>/g,'')));}return values.join(' ').trim();};
 const year=tag('264','c')||tag('260','c'),pages=tag('300','a'),title=tag('245','ab').replace(/[\s/:;]+$/,'');if(!title)continue;records.push({isbn:normalizedIsbn((tag('020','a').match(/[0-9Xx-]{10,20}/)||[])[0]||''),title,author:tag('100','a')||tag('110','a')||tag('700','a'),publisher:tag('264','b')||tag('260','b'),publishYear:(year.match(/\d{4}/)||[])[0]?Number(year.match(/\d{4}/)[0]):null,pages:/^\d+\b/.test(pages)?Number(pages.match(/^\d+/)[0]):null,price:null,edition:tag('250','a'),category:tag('650','a'),callNumber:tag('082','a'),description:tag('520','a')});if(records.length>=8)break;}
 return records;
}
export async function lookupSru(c,s,q,index){
 const query=cleanText(q,200);if(!query)throw fail(400,'Enter an actual catalog query.');if(!['isbn','author','title'].includes(index))throw fail(400,'Choose title, author or ISBN search.');
 const cql=({isbn:'bath.isbn',author:'dc.creator',title:'dc.title'})[index]+'="'+query.replace(/["\\]/g,' ')+'"';
 const url=new URL('https://lx2.loc.gov:210/LCDB');for(const [k,v] of Object.entries({version:'1.1',operation:'searchRetrieve',query:cql,maximumRecords:'8',recordSchema:'marcxml'}))url.searchParams.set(k,v);
 const records=parseSruMetadata(await boundedFetch(url));if(!records.length)throw fail(404,'No MARC catalog records matched this query.');return{records:await stageCatalogRecords(c,s,records,'Library of Congress SRU'),source:'Library of Congress SRU'};
}
