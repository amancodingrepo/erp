import {randomUUID} from 'node:crypto';
import {fail,definitions,values,snake} from './libraryModel.js';

export async function transferTargets(c,s,context){
 if(!context.isSuperAdmin)return{schools:[]};
 const schools=(await c.query('SELECT id,name AS "schoolName",code AS "schoolCode" FROM "Campus" WHERE id<>$1 ORDER BY name,id',[s])).rows;
 try{for(const school of schools){await c.query("SELECT set_config('app.school_id',$1,true)",[school.id]);school.shelves=(await c.query('SELECT id,shelf_code AS "shelfCode",shelf_label AS "shelfLabel" FROM public.library_shelves WHERE school_id=$1 ORDER BY shelf_code',[school.id])).rows.map(r=>({...r,id:Number(r.id)}));}}finally{await c.query("SELECT set_config('app.school_id',$1,true)",[s]);}
 return{schools};
}
export async function transferCopy(c,s,actor,p,context){
 if(!context.isSuperAdmin)throw fail(403,'Inter-school transfers require authenticated Super Admin access to both schools.');
 if(!/^[A-Za-z0-9_-]{8,64}$/.test(p.toSchoolId||'')||p.toSchoolId===s)throw fail(400,'Choose a different authorized school.');
 if(typeof p.targetShelfCode!=='string'||!p.targetShelfCode.trim())throw fail(400,'Choose the actual destination shelf.');
 // A nonblocking transaction lock prevents reverse-direction transfer deadlocks.
 if(!(await c.query("SELECT pg_try_advisory_xact_lock(hashtext('library-copy-transfer')) AS locked")).rows[0].locked)throw fail(409,'Another branch transfer is in progress. Retry after it finishes.');
 const source=(await c.query(`SELECT c.*,b.isbn,b.title,b.subtitle,b.author,b.publisher,b.publish_year,b.edition,b.category,b.language,b.call_number,b.pages,b.price,b.is_reference_only,b.description FROM public.library_copies c JOIN public.library_books b ON b.school_id=c.school_id AND b.id=c.book_id WHERE c.school_id=$1 AND c.book_id=$2 AND c.accession_no=$3 FOR UPDATE OF c`,[s,p.bookId,p.accessionNo])).rows[0];
 if(!source||source.status!=='Available'||source.transferred_out)throw fail(409,'Only a genuine available copy may be transferred.');
 if((await c.query("SELECT 1 FROM public.library_reservations WHERE school_id=$1 AND book_id=$2 AND status IN ('Waiting','Ready') AND expiry_date>=current_date",[s,source.book_id])).rowCount)throw fail(409,'Resolve active title holds before transferring this copy.');
 const target=(await c.query('SELECT id FROM "Campus" WHERE id=$1',[p.toSchoolId])).rows[0];if(!target)throw fail(404,'Destination school is unavailable.');
 const sourceUid=(await c.query('SELECT uid FROM public.library_rfid_assignments WHERE school_id=$1 AND copy_id=$2',[s,source.id])).rows[0]?.uid;
 let destCopy;
 try{
  await c.query("SELECT set_config('app.school_id',$1,true)",[target.id]);
  if(!(await c.query('SELECT school_id FROM public.library_settings WHERE school_id=$1 FOR UPDATE',[target.id])).rowCount)throw fail(409,'Open and configure the destination Library before transferring.');
  if(!(await c.query('SELECT 1 FROM public.library_shelves WHERE school_id=$1 AND shelf_code=$2',[target.id,p.targetShelfCode])).rowCount)throw fail(400,'The destination shelf is not saved in that school.');
  const canonical=String(source.isbn||'').replace(/[^0-9Xx]/g,'').toUpperCase();
  let book=(await c.query(`SELECT id FROM public.library_books WHERE school_id=$1 AND (($2<>'' AND upper(regexp_replace(isbn,'[^0-9Xx]','','g'))=$2) OR ($2='' AND lower(title)=lower($3) AND lower(author)=lower($4))) ORDER BY id LIMIT 1 FOR UPDATE`,[target.id,canonical,source.title,source.author])).rows[0];
  if(!book){const input=Object.fromEntries(Object.keys(definitions.books.fields).map(k=>[k,source[snake(k)]]));input.addedDate=(await c.query('SELECT current_date::text AS date')).rows[0].date;input.rackShelf=p.targetShelfCode;const v=values('books',input),keys=Object.keys(v),params=[target.id,...Object.values(v)];book=(await c.query(`INSERT INTO public.library_books(school_id,${keys.map(snake).join(',')}) VALUES(${params.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING id`,params)).rows[0];}
  const next=Number((await c.query("SELECT nextval(pg_get_serial_sequence('public.library_copies','id')) AS id")).rows[0].id),accession='ACC-'+next;
  destCopy=(await c.query(`INSERT INTO public.library_copies(school_id,id,book_id,accession_no,barcode,status,condition,rack_location,acquired_date,notes) VALUES($1,$2,$3,$4,$4,'Available',$5,$6,current_date,$7) RETURNING id`,[target.id,next,book.id,accession,source.condition,p.targetShelfCode,'Transferred from '+source.accession_no])).rows[0];
  if(sourceUid)await c.query('INSERT INTO public.library_rfid_assignments(school_id,uid,copy_id) VALUES($1,$2,$3)',[target.id,sourceUid,destCopy.id]);
  await c.query('UPDATE public.library_settings SET revision=revision+1 WHERE school_id=$1',[target.id]);
 }finally{await c.query("SELECT set_config('app.school_id',$1,true)",[s]);}
 await c.query('UPDATE public.library_copies SET transferred_out=true,updated_at=now() WHERE school_id=$1 AND id=$2',[s,source.id]);
 await c.query('DELETE FROM public.library_rfid_assignments WHERE school_id=$1 AND copy_id=$2',[s,source.id]);
 const transferNo='TRF-'+randomUUID().toUpperCase();
 await c.query(`INSERT INTO public.library_copy_transfers(school_id,transfer_no,source_copy_id,destination_school_id,destination_copy_id,destination_shelf,actor_id,actor_name,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[s,transferNo,source.id,target.id,destCopy.id,p.targetShelfCode,context.userId,actor,typeof p.notes==='string'?p.notes.trim().slice(0,10000):'']);
 return{message:'Book copy transferred atomically; source lending history preserved.',transferNo};
}
