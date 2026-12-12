import {fail} from './libraryModel.js';
import {hashPayload} from './libraryFinalCore.js';
import {requireCapability} from './libraryFinalAccess.js';

const omitted=new Set(['library_action_receipts','library_restore_previews','library_catalog_staging']);
const format='school-world-library-relational-v1';
const quote=s=>'"'+s.replaceAll('"','""')+'"';
export async function backupTables(c){
 const rows=(await c.query("SELECT c.relname AS table_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'library_%' ORDER BY c.relname")).rows.map(r=>r.table_name).filter(t=>!omitted.has(t));
 const set=new Set(rows),deps=new Map();for(const t of rows){const fk=(await c.query("SELECT DISTINCT confrelid::regclass::text AS target FROM pg_constraint WHERE conrelid=$1::regclass AND contype='f'",['public.'+t])).rows.map(r=>r.target.replace(/^public\./,'')).filter(d=>d!==t&&set.has(d));deps.set(t,fk);}
 const ordered=[],visiting=new Set(),done=new Set();const visit=t=>{if(done.has(t))return;if(visiting.has(t))throw fail(409,'Library schema has a cyclic restore dependency.');visiting.add(t);for(const d of deps.get(t))visit(d);visiting.delete(t);done.add(t);ordered.push(t);};for(const t of rows)visit(t);return ordered;
}
export async function exportBackup(c,s,context){
 requireCapability(context,'canManageBackup');const tables={};for(const table of await backupTables(c))tables[table]=(await c.query('SELECT * FROM public.'+quote(table)+' WHERE school_id=$1',[s])).rows;
 return{format,schoolId:s,exportedAt:(await c.query('SELECT now() AS time')).rows[0].time,tables};
}
async function validateBundle(c,s,bundle){
 if(!bundle||bundle.format!==format||bundle.schoolId!==s||!bundle.tables||typeof bundle.tables!=='object'||Array.isArray(bundle.tables))throw fail(400,'Use a School World relational backup from this same school.');
 const serialized=JSON.stringify(bundle);if(Buffer.byteLength(serialized)>20_000_000)throw fail(413,'Library backup exceeds the 20 MB limit.');
 const tables=await backupTables(c),keys=Object.keys(bundle.tables);if(keys.length!==tables.length||keys.some(k=>!tables.includes(k)))throw fail(400,'Backup tables do not match the current Library schema. Export a current-version backup first.');
 const columns={};let count=0;for(const table of tables){const records=bundle.tables[table];if(!Array.isArray(records)||records.length>100000)throw fail(400,'Invalid backup table rows.');count+=records.length;if(count>250000)throw fail(400,'Backup row limit exceeded.');columns[table]=(await c.query("SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='' ORDER BY attnum",['public.'+table])).rows.map(r=>r.attname);
  for(const row of records){if(!row||typeof row!=='object'||Array.isArray(row)||row.school_id!==s||Object.keys(row).length!==columns[table].length||Object.keys(row).some(k=>!columns[table].includes(k)))throw fail(400,'Backup row columns or school ownership are invalid.');for(const v of Object.values(row))if(v!==null&&typeof v==='object'||typeof v==='string'&&v.length>100000)throw fail(400,'Backup records must contain scalar relational values only.');}
 }
 if(bundle.tables.library_settings.length!==1)throw fail(400,'Backup must contain exactly one Library settings row.');
 return{tables,columns,count,hash:hashPayload(bundle)};
}
export async function previewBackup(c,s,bundle,context){
 requireCapability(context,'canManageBackup');const checked=await validateBundle(c,s,bundle),cfg=(await c.query('SELECT revision FROM public.library_settings WHERE school_id=$1 FOR SHARE',[s])).rows[0];
 const token=(await c.query('INSERT INTO public.library_restore_previews(school_id,actor_id,payload_hash,revision) VALUES($1,$2,$3,$4) RETURNING token',[s,context.userId,checked.hash,cfg.revision])).rows[0].token;
 return{previewToken:token,summary:{books:bundle.tables.library_books.length,members:bundle.tables.library_members.length,circulations:bundle.tables.library_circulations.length,fines:bundle.tables.library_fines.length,totalRows:checked.count},revision:Number(cfg.revision)};
}
export async function restoreBackup(c,s,p,context){
 requireCapability(context,'canManageBackup');const checked=await validateBundle(c,s,p.bundle),preview=(await c.query('SELECT * FROM public.library_restore_previews WHERE school_id=$1 AND token=$2 AND actor_id=$3 AND created_at>now()-interval \'15 minutes\' FOR UPDATE',[s,p.previewToken,context.userId])).rows[0];
 const cfg=(await c.query('SELECT * FROM public.library_settings WHERE school_id=$1 FOR UPDATE',[s])).rows[0];if(!preview||preview.payload_hash!==checked.hash||Number(preview.revision)!==Number(cfg.revision))throw fail(409,'Backup preview is stale or changed. Preview it again before restoring.');
 // Paid/waived settlements and real provider dispatches cannot be undone by a stale backup.
 const settled=(await c.query("SELECT id,status,amount,receipt_no FROM public.library_fines WHERE school_id=$1 AND status IN ('Paid','Waived')",[s])).rows;for(const fine of settled){const row=p.bundle.tables.library_fines.find(r=>String(r.id)===String(fine.id));if(!row||row.status!==fine.status||Number(row.amount)!==Number(fine.amount)||row.receipt_no!==fine.receipt_no)throw fail(409,'This backup would undo a recorded fine settlement. Use a current backup.');}
 for(const [table,statuses] of [['library_payment_links',['Created','Paid']],['library_message_outbox',['Pending','Sending','Dispatched','Failed']]]){const immutable=(await c.query('SELECT * FROM public.'+quote(table)+' WHERE school_id=$1 AND status=ANY($2::text[])',[s,statuses])).rows;for(const row of immutable){const restored=p.bundle.tables[table].find(r=>String(r.id)===String(row.id));if(!restored||hashPayload(JSON.parse(JSON.stringify(row)))!==hashPayload(restored))throw fail(409,'Backup would change verified payment or delivery history. Export a current backup.');}}
 // Physical transfers are immutable across both school contexts; a source backup
 // must never resurrect a copy that is already available at its destination.
 for(const table of ['library_copy_transfers']){
  const rows=(await c.query('SELECT * FROM public.'+quote(table)+' WHERE school_id=$1',[s])).rows;
  for(const row of rows){const restored=p.bundle.tables[table].find(r=>String(r.id)===String(row.id));if(!restored||hashPayload(JSON.parse(JSON.stringify(row)))!==hashPayload(restored))throw fail(409,'Backup would undo a completed branch transfer. Export a current backup.');}
 }
 const transferred=(await c.query('SELECT id FROM public.library_copies WHERE school_id=$1 AND transferred_out',[s])).rows;
 for(const row of transferred)if(!p.bundle.tables.library_copies.some(r=>String(r.id)===String(row.id)&&r.transferred_out===true))throw fail(409,'Backup would resurrect a transferred copy. Export a current backup.');
 const incoming=(await c.query('SELECT destination_copy_id FROM public.library_copy_transfers WHERE destination_school_id=$1',[s])).rows;
 for(const row of incoming)if(!p.bundle.tables.library_copies.some(r=>String(r.id)===String(row.destination_copy_id)))throw fail(409,'Backup would remove an incoming transferred copy.');
 if((p.bundle.tables.library_copy_transfers||[]).length)throw fail(409,'A Library with cross-school transfers requires a coordinated database restore; single-school restore is unavailable to preserve transfer history.');
 for(const table of [...checked.tables].reverse())await c.query('DELETE FROM public.'+quote(table)+' WHERE school_id=$1',[s]);
 for(const table of checked.tables){const cols=checked.columns[table];for(const input of p.bundle.tables[table]){const row={...input};if(table==='library_settings'){row.revision=cfg.revision;if(cfg.access_mode_locked&&!context.isSuperAdmin){row.access_mode=cfg.access_mode;row.access_mode_locked=true;row.opac_enabled=cfg.opac_enabled;}}
   const params=cols.map(k=>row[k]);await c.query('INSERT INTO public.'+quote(table)+'('+cols.map(quote).join(',')+') VALUES('+params.map((_,i)=>'$'+(i+1)).join(',')+')',params);
  }
  if(cols.includes('id')){const seq=(await c.query('SELECT pg_get_serial_sequence($1,\'id\') AS seq',['public.'+table])).rows[0].seq;if(seq){const max=Math.max(0,...p.bundle.tables[table].map(r=>Number(r.id)));if(max){const last=(await c.query('SELECT last_value FROM '+seq)).rows[0].last_value;if(Number(last)<max)await c.query('SELECT setval($1::regclass,$2,true)',[seq,max]);}}}
 }
 await c.query('DELETE FROM public.library_restore_previews WHERE school_id=$1',[s]);return{message:'Library records restored transactionally from the validated school backup.'};
}
