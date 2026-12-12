import {fail} from './libraryModel.js';

export function normalizeRfid(value){
 if(typeof value!=='string')throw fail(400,'Enter an RFID UID.');
 const uid=value.trim().toUpperCase();
 if(!/^[A-Z0-9._:/+-]{1,128}$/.test(uid))throw fail(400,'RFID UID must contain 1–128 letters, digits or reader separators.');
 return uid;
}
export async function bindRfid(c,s,{copyId=null,memberId=null,uid}){
 if((copyId===null)===(memberId===null))throw fail(400,'Choose one RFID target.');
 const normalized=uid==null||uid===''?null:normalizeRfid(uid);
 if(copyId!==null&&!(await c.query('SELECT 1 FROM public.library_copies WHERE school_id=$1 AND id=$2',[s,copyId])).rowCount)throw fail(404,'Copy not found in this school.');
 if(memberId!==null&&!(await c.query('SELECT 1 FROM public.library_members WHERE school_id=$1 AND id=$2',[s,memberId])).rowCount)throw fail(404,'Member not found in this school.');
 const column=copyId!==null?'copy_id':'member_id',id=copyId??memberId;
 if(normalized){const old=(await c.query('SELECT copy_id,member_id FROM public.library_rfid_assignments WHERE school_id=$1 AND uid=$2',[s,normalized])).rows[0];if(old&&Number(old[column])!==Number(id))throw fail(409,'This RFID UID is already assigned to another copy or member.');}
 await c.query(`DELETE FROM public.library_rfid_assignments WHERE school_id=$1 AND ${column}=$2`,[s,id]);
 if(normalized)await c.query('INSERT INTO public.library_rfid_assignments(school_id,uid,copy_id,member_id) VALUES($1,$2,$3,$4)',[s,normalized,copyId,memberId]);
 return normalized;
}
export async function recordRfidEvent(c,s,actor,event,context={}){
 const row=(await c.query(`INSERT INTO public.library_rfid_events(school_id,actor,event_type,source,gate_name,tag_uid,copy_id,member_id,loan_id,verdict,copy_status,request_id)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,occurred_at`,[s,actor,event.type,event.source||'desk',event.gateName||null,event.uid,event.copyId||null,event.memberId||null,event.loanId||null,event.verdict||'SAVED',event.copyStatus||null,context.requestId||null])).rows[0];
 return {id:Number(row.id),timestamp:new Date(row.occurred_at).toISOString(),tagUid:event.uid,verdict:event.verdict||'SAVED',gateName:event.gateName||'',copyStatus:event.copyStatus||'',...event};
}
export async function readRfidEvents(c,s,{requestId=null}={}){
 return(await c.query(`SELECT e.id,e.occurred_at AS timestamp,e.tag_uid AS "tagUid",e.verdict,e.event_type AS "eventType",e.actor,e.activity_action AS action,e.activity_details AS details,e.source,e.gate_name AS "gateName",e.copy_status AS "copyStatus",c.accession_no AS "accessionNo",b.title AS "bookTitle",c.rack_location AS "rackLocation",m.name AS "memberName",l.loan_no AS "loanNo"
 FROM public.library_rfid_events e LEFT JOIN public.library_copies c ON c.school_id=e.school_id AND c.id=e.copy_id LEFT JOIN public.library_books b ON b.school_id=c.school_id AND b.id=c.book_id LEFT JOIN public.library_members m ON m.school_id=e.school_id AND m.id=e.member_id LEFT JOIN public.library_circulations l ON l.school_id=e.school_id AND l.id=e.loan_id WHERE e.school_id=$1 AND ($2::uuid IS NULL OR e.request_id=$2) ORDER BY e.id DESC LIMIT 500`,[s,requestId])).rows.map(e=>({...e,id:Number(e.id),timestamp:new Date(e.timestamp).toISOString(),module:'Library',action:e.eventType==='issue'?'issueBook':e.eventType==='return'?'returnBook':e.eventType==='activity'?e.action:e.eventType}));
}
export async function gateCheck(c,s,actor,p,context){
 const uid=normalizeRfid(p.tagUid);const gate=typeof p.gateName==='string'?p.gateName.trim():'';
 if(!gate||gate.length>160)throw fail(400,'Enter the actual gate name.');
 const item=(await c.query(`SELECT c.*,b.title FROM public.library_rfid_assignments a JOIN public.library_copies c ON c.school_id=a.school_id AND c.id=a.copy_id JOIN public.library_books b ON b.school_id=c.school_id AND b.id=c.book_id WHERE a.school_id=$1 AND a.uid=$2`,[s,uid])).rows[0];
 let loan;if(item)loan=(await c.query("SELECT id,member_id FROM public.library_circulations WHERE school_id=$1 AND book_id=$2 AND accession_no=$3 AND status IN ('Issued','Overdue')",[s,item.book_id,item.accession_no])).rows[0];
 const verdict=!item?'UNKNOWN':item.status==='Issued'&&loan?'AUTHORIZED':'ALARM';
 const event=await recordRfidEvent(c,s,actor,{type:'gate',source:'gate-check',gateName:gate,uid,copyId:item?.id,memberId:loan?.member_id,loanId:loan?.id,verdict,copyStatus:item?.status||'Unregistered'},context);
 return{...event,accessionNo:item?.accession_no,bookTitle:item?.title,rackLocation:item?.rack_location};
}
export async function expireAllocatedHolds(c,s){
 const today=(await c.query('SELECT current_date::text AS date')).rows[0].date;
 const expired=(await c.query("UPDATE public.library_reservations SET status='Expired',allocated_copy_id=NULL,updated_at=now() WHERE school_id=$1 AND status IN ('Waiting','Ready') AND expiry_date<current_date RETURNING id",[s])).rowCount;
 const released=(await c.query("UPDATE public.library_copies c SET status='Available',updated_at=now() WHERE c.school_id=$1 AND NOT c.transferred_out AND c.status='Reserved' AND NOT EXISTS(SELECT 1 FROM public.library_reservations r WHERE r.school_id=c.school_id AND r.allocated_copy_id=c.id AND r.status='Ready' AND r.expiry_date>=current_date) RETURNING c.id,c.book_id",[s])).rows;
 let allocated=0;
 // Existing074 Ready holds had no specific-copy reference. Assign genuine free
 // copies in FIFO order; never mark an issued/repair copy reserved.
 const legacy=(await c.query("SELECT id,book_id FROM public.library_reservations WHERE school_id=$1 AND status='Ready' AND allocated_copy_id IS NULL AND expiry_date>=current_date ORDER BY id",[s])).rows;
 for(const hold of legacy){const item=(await c.query("SELECT id FROM public.library_copies WHERE school_id=$1 AND book_id=$2 AND status='Available' AND NOT transferred_out ORDER BY id LIMIT 1 FOR UPDATE",[s,hold.book_id])).rows[0];if(item&&await allocateHold(c,s,hold.book_id,item.id,today))allocated++;}
 for(const item of released)if(await allocateHold(c,s,item.book_id,item.id,today))allocated++;
 return expired+released.length+allocated;
}
export async function allocateHold(c,s,bookId,copyId,today){
 const item=(await c.query("SELECT id,accession_no FROM public.library_copies WHERE school_id=$1 AND book_id=$2 AND id=$3 AND status='Available' AND NOT transferred_out FOR UPDATE",[s,bookId,copyId])).rows[0];if(!item)return null;
 const h=(await c.query(`SELECT r.*,r.expiry_date::text AS hold_expiry_date,m.name,m.card_no,b.title FROM public.library_reservations r JOIN public.library_members m ON m.school_id=r.school_id AND m.id=r.member_id JOIN public.library_books b ON b.school_id=r.school_id AND b.id=r.book_id JOIN public.library_settings cfg ON cfg.school_id=r.school_id
 WHERE r.school_id=$1 AND r.book_id=$2 AND r.status IN ('Waiting','Ready') AND r.allocated_copy_id IS NULL AND r.expiry_date>=$3 AND m.status='Active' AND (NOT cfg.block_expired_members OR m.expiry_date>=$3) ORDER BY r.id LIMIT 1 FOR UPDATE OF r`,[s,bookId,today])).rows[0];if(!h)return null;
 await c.query("UPDATE public.library_reservations SET status='Ready',allocated_copy_id=$3,notified=false,updated_at=now() WHERE school_id=$1 AND id=$2",[s,h.id,copyId]);
 await c.query("UPDATE public.library_copies SET status='Reserved',updated_at=now() WHERE school_id=$1 AND id=$2",[s,copyId]);
 return{holdNo:h.hold_no,bookTitle:h.title,accessionNo:item.accession_no,memberName:h.name,memberCardNo:h.card_no,expiryDate:h.hold_expiry_date};
}
export async function noDues(c,s,memberId){
 if(!Number.isSafeInteger(Number(memberId))||Number(memberId)<=0)throw fail(400,'Invalid member.');
 const member=(await c.query('SELECT id,name,card_no AS "cardNo",department,type,status,joined_date::text AS "joinedDate",expiry_date::text AS "expiryDate" FROM public.library_members WHERE school_id=$1 AND id=$2',[s,memberId])).rows[0];if(!member)throw fail(404,'Member not found in this school.');
 const row=(await c.query(`SELECT (SELECT count(*) FROM public.library_circulations WHERE school_id=$1 AND member_id=$2 AND status IN ('Issued','Overdue'))::int AS "activeLoans",(SELECT COALESCE(sum(amount),0) FROM public.library_fines WHERE school_id=$1 AND member_id=$2 AND status='Unpaid') AS "unpaidAmount",current_date::text AS "issuedDate",now() AS "issuedAt",(SELECT library_name FROM public.library_settings WHERE school_id=$1) AS "libraryName"`,[s,memberId])).rows[0];
 const unresolvedLost=Number((await c.query("SELECT count(*) FROM public.library_circulations l WHERE l.school_id=$1 AND l.member_id=$2 AND l.status='Lost' AND NOT EXISTS(SELECT 1 FROM public.library_fines f WHERE f.school_id=l.school_id AND f.circulation_id=l.id AND f.reason='Lost Book' AND f.status IN ('Paid','Waived'))",[s,memberId])).rows[0].count);
 if(row.activeLoans>0||Number(row.unpaidAmount)>0||unresolvedLost>0)throw fail(409,'No-dues certificate is unavailable: return issued books and settle outstanding fines or unresolved lost-book charges.');
 const settings=(await c.query('SELECT library_name AS "libraryName",branch_code AS "branchCode",academic_term AS "academicTerm" FROM public.library_settings WHERE school_id=$1',[s])).rows[0];
 return{member:{...member,id:Number(member.id)},...row,currentDate:row.issuedDate,certificateDate:row.issuedDate,settings,unpaidAmount:Number(row.unpaidAmount),cleared:true};
}
export async function syncLibraryMembers(c,s,p,today,insert){
 if(!['students','staff'].includes(p.source))throw fail(400,'Choose the authorized students or staff source.');
 const year=(await c.query(`SELECT "endDate"::date::text AS end_date FROM "AcademicSession" WHERE "campusId"=$1 AND "isCurrent" AND "endDate" IS NOT NULL AND "endDate"::date>=$2::date ORDER BY "startDate" DESC NULLS LAST LIMIT 1`,[s,today])).rows[0];
 if(!year?.end_date)throw fail(409,'Save a current academic year with its real end date before importing members.');
 const rows=p.source==='students'?(await c.query(`SELECT id,btrim(concat_ws(' ',"firstName",NULLIF("middleName",''),NULLIF("lastName",''))) AS name,email,COALESCE(mobile,phone) AS phone,COALESCE("admittedClass",'') AS department,"admissionNo" AS card_no,'Student' AS member_type FROM "Student" WHERE "campusId"=$1 AND status='ACTIVE' ORDER BY id`,[s])).rows:(await c.query(`SELECT s.id,btrim(concat_ws(' ',s."firstName",NULLIF(s."lastName",''))) AS name,s.email,s.phone,COALESCE(d.name,'') AS department,s."employeeId" AS card_no,CASE WHEN lower(COALESCE(d.name,'')) ~ 'teacher|faculty|lecturer' THEN 'Faculty' ELSE 'Staff' END AS member_type FROM "Staff" s LEFT JOIN "Designation" d ON d.id=s."designationId" WHERE s."campusId"=$1 AND s."isActive" ORDER BY s.id`,[s])).rows;
 const sourceColumn=p.source==='students'?'student_id':'person_id';let importedCount=0,skippedCount=0,reviewCount=0;
 for(const row of rows){
  if((await c.query(`SELECT 1 FROM public.library_member_sources WHERE school_id=$1 AND ${sourceColumn}=$2`,[s,row.id])).rowCount){skippedCount++;continue;}
  if(!row.name?.trim()){reviewCount++;continue;}
  if((await c.query("SELECT 1 FROM public.library_members WHERE school_id=$1 AND (($2<>'' AND lower(btrim(card_no))=lower(btrim($2))) OR ($3<>'' AND lower(btrim(email))=lower(btrim($3))) OR (type=$5 AND lower(btrim(regexp_replace(name,'\\s+',' ','g')))=lower(btrim(regexp_replace($4,'\\s+',' ','g')))))",[s,row.card_no||'',row.email||'',row.name,row.member_type])).rowCount){reviewCount++;continue;}
  const expiry=year.end_date;
  const member=await insert('members',{cardNo:'',name:row.name,email:row.email||'',phone:row.phone||'',department:row.department||'',type:row.member_type,status:'Active',joinedDate:today,expiryDate:expiry,address:''});
  await c.query(`INSERT INTO public.library_member_sources(school_id,member_id,${sourceColumn}) VALUES($1,$2,$3)`,[s,member.id,row.id]);importedCount++;
 }
 return{importedCount,skippedCount,reviewCount,message:`Imported ${importedCount} member(s); ${skippedCount} already linked; ${reviewCount} require identity review.`};
}
export async function readLibraryIntegration(c,s,canManageSchools){
 const school=(await c.query('SELECT id,name AS "schoolName",code AS "schoolCode",address AS city,"createdAt" FROM "Campus" WHERE id=$1',[s])).rows[0];
 const info=(await c.query("SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'library_%'")).rows[0];
 const logo=(await c.query(`SELECT value->>'logoDataUrl' AS url FROM "Setting" WHERE "campusId"=$1 AND key='school-world-config' AND COALESCE(value->>'logoDataUrl','') ~ '^data:image/(jpeg|png|webp);base64,'`,[s])).rows[0];
 return{activeSchoolId:s,dbStatus:{storageMode:'postgresql',schemaName:'public.library_*',connected:true,rlsEnabled:false,tableCount:info.count},schools:school?[school]:[],sources:[{key:'students',label:'Current school students'},{key:'staff',label:'Current school staff / faculty'}],brandingUrl:typeof logo?.url==='string'?logo.url:'',brandingHref:null,schoolManagementHref:null,canManageSchools,canManageBranding:canManageSchools,brandingUnavailableReason:canManageSchools?'':'School branding is managed in Campus Settings.'};
}
export async function librarySchemaSql(c){
 const tables=(await c.query("SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'library_%' AND c.relname NOT IN ('library_action_receipts','library_restore_previews','library_catalog_staging') ORDER BY c.relname")).rows;
 const statements=['-- Read-only Library schema reference. No school records or credentials.','-- Ordinary public.library_* tables scoped by school_id (Campus.id). Row level security is not enabled.'];
 const quote=s=>'"'+s.replaceAll('"','""')+'"';
 for(const {relname} of tables){
  const cols=(await c.query("SELECT a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,pg_get_expr(d.adbin,d.adrelid) AS default_value FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=$1::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum",['public.'+relname])).rows;
  statements.push('CREATE TABLE public.'+quote(relname)+' (\n'+cols.map(col=>'  '+quote(col.attname)+' '+col.type+(col.attnotnull?' NOT NULL':'')+(col.default_value?' DEFAULT '+col.default_value:'')).join(',\n')+'\n);');
  const constraints=(await c.query('SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid=$1::regclass ORDER BY conname',['public.'+relname])).rows;
  for(const row of constraints)statements.push('ALTER TABLE public.'+quote(relname)+' ADD CONSTRAINT '+quote(row.conname)+' '+row.definition+';');
 }
 return statements.join('\n\n')+'\n';
}
