import {createHash,randomUUID} from 'node:crypto';
import {fail} from './libraryModel.js';
import {requestContext,capabilities,requireCapability,opacIdentity,filterOpacState} from './libraryFinalAccess.js';
import {lookupIsbn,lookupSru,previewCatalogImport} from './libraryFinalCatalog.js';
import {exportBackup,previewBackup} from './libraryFinalBackup.js';
import {transferTargets} from './libraryFinalTransfer.js';
import {recordActivity} from './libraryFinalCore.js';
import {previewMessages,dispatchMessages,testMessageGateway,createFineLink,verifyFineLink} from './libraryFinalProviders.js';
import {assertLibraryOrigin} from './libraryOrigin.js';

export async function decorateLibraryState(c,s,state,context){
 const code=context.isSuperAdmin?'super_admin':context.userRole;
 return{...state,capabilities:capabilities(context),identity:{...(await opacIdentity(c,s,context)),role:code,isSuperAdmin:context.isSuperAdmin},settings:{...state.settings,activeDeskRole:({library_librarian:'librarian',library_assistant:'assistant'})[code]||code}};
}
export function registerLibraryFinalRoutes(app,{db,authenticate,requireRole,getSchoolIdForRequest,wrap,gate,can,initialize,readLibraryState,applyLibraryAction}){
 const origin=req=>assertLibraryOrigin(req);
 const name=req=>req.user.name||req.user.person_full_name||req.user.email||req.user.id;
 const opacGate=[authenticate,requireRole('school_admin','principal','staff','teacher','student','parent','transport_admin')];
 async function transaction(req,fn,{write=false,capability=null,staff=true,includeState=false}={}){
  if(write)origin(req);if(staff)can(req,'view');const context=requestContext(req);if(capability)requireCapability(context,capability);
  const s=await getSchoolIdForRequest(req),c=await db.connect();try{await c.query('BEGIN');await c.query("SET LOCAL TIME ZONE 'Asia/Kolkata'");await initialize(c,s);await c.query('SELECT school_id FROM public.library_settings WHERE school_id=$1 '+(write?'FOR UPDATE':'FOR SHARE'),[s]);
   const result=await fn(c,s,context);if(write&&includeState)await c.query('UPDATE public.library_settings SET revision=revision+1 WHERE school_id=$1',[s]);const state=includeState?await decorateLibraryState(c,s,await readLibraryState(c,s),context):undefined;await c.query('COMMIT');return{...result,...(state?{state}:{})};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 app.get('/api/library/catalog/isbn-lookup',...gate,wrap(async(req,res)=>{can(req,'create');res.set('Cache-Control','no-store').json(await transaction(req,(c,s)=>lookupIsbn(c,s,req.query.isbn)));}));
 app.get('/api/library/catalog/sru-lookup',...gate,wrap(async(req,res)=>{can(req,'create');res.set('Cache-Control','no-store').json(await transaction(req,(c,s)=>lookupSru(c,s,req.query.query||req.query.q,req.query.index||req.query.mode||'title')));}));
 app.post('/api/library/catalog/import-preview',...gate,wrap(async(req,res)=>{can(req,'create');res.set('Cache-Control','no-store').json(await transaction(req,async(c,s)=>{const preview=await previewCatalogImport(c,s,req.body);const cfg=(await c.query('SELECT revision FROM public.library_settings WHERE school_id=$1',[s])).rows[0];return{...preview,revision:Number(cfg.revision)};},{write:true}));}));
 app.get('/api/library/transfer-targets',...gate,wrap(async(req,res)=>{res.set('Cache-Control','no-store').json(await transaction(req,(c,s,ctx)=>transferTargets(c,s,ctx),{capability:'canTransferBooks'}));}));
 app.get('/api/library/backup/export',...gate,wrap(async(req,res)=>{const bundle=await transaction(req,(c,s,ctx)=>exportBackup(c,s,ctx),{capability:'canManageBackup'});res.set('Cache-Control','no-store').type('application/json').attachment('school-world-library-backup.json').send(JSON.stringify(bundle));}));
 app.post('/api/library/backup/preview',...gate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,(c,s,ctx)=>previewBackup(c,s,req.body?.bundle,ctx),{write:true,capability:'canManageBackup'}))));
 app.post('/api/library/alerts/preview-auto-sms',...gate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,(c,s)=>previewMessages(c,s,{loanId:req.body?.circulationId,targetMemberType:req.body?.targetMemberType??'All',includeAllOverdue:req.body?.includeAllOverdue??false}),{write:true,capability:'canEditSettings'}))));
 app.post('/api/library/alerts/run-auto-sms',...gate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,(c,s)=>dispatchMessages(c,s,{loanId:req.body?.circulationId,targetMemberType:req.body?.targetMemberType??'All',includeAllOverdue:req.body?.includeAllOverdue??false,actor:name(req),manual:true}),{write:true,capability:'canEditSettings',includeState:true}))));
 app.post('/api/library/alerts/test-gateway',...gate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,async(c,s,ctx)=>{const result=await testMessageGateway(c,s,{phone:req.body?.phone,actor:name(req)});await recordActivity(c,s,name(req),'testMessageGateway','Provider test requested for the explicitly entered recipient.',randomUUID());return result;},{write:true,capability:'canEditSettings'}))));
 // A desk reminder can be dispatched without granting permission to edit settings.
 app.post('/api/library/alerts/dispatch-overdue',...gate,wrap(async(req,res)=>{can(req,'edit');res.set('Cache-Control','no-store').json(await transaction(req,(c,s)=>dispatchMessages(c,s,{loanId:req.body?.circulationId,targetMemberType:req.body?.targetMemberType??'All',includeAllOverdue:req.body?.includeAllOverdue??false,actor:name(req),manual:true}),{write:true,includeState:true}));}));
 async function payment(req,fn){return transaction(req,async(c,s,ctx)=>{
  const cfg=(await c.query('SELECT opac_enabled FROM public.library_settings WHERE school_id=$1',[s])).rows[0];
  const fineId=Number(req.body?.fineId);if(!Number.isSafeInteger(fineId)||fineId<=0)throw fail(400,'Choose a saved Library fine.');
  const student=['student','parent'].includes(ctx.userRole);
  if(student){if(!cfg.opac_enabled)throw fail(403,'Student OPAC is disabled.');const own=await opacIdentity(c,s,ctx);if(!own.memberId||!(await c.query('SELECT 1 FROM public.library_fines WHERE school_id=$1 AND id=$2 AND member_id=$3',[s,fineId,own.memberId])).rowCount)throw fail(403,'Only your own authenticated fine may be paid.');}
  else{can(req,'view');requireCapability(ctx,'canCollectFines');}
  const result=await fn(c,s,fineId,ctx);await c.query('UPDATE public.library_settings SET revision=revision+1 WHERE school_id=$1',[s]);await recordActivity(c,s,name(req),fn===createFineLink?'createFineLink':'verifyFineLink','Fine '+fineId,randomUUID());
  const state=await readLibraryState(c,s);return{...result,state:student?filterOpacState(state,await opacIdentity(c,s,ctx)):await decorateLibraryState(c,s,state,ctx)};
 },{write:true,staff:false});}
 app.post('/api/library/payments/create-link',...opacGate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await payment(req,createFineLink))));
 app.post('/api/library/payments/verify-link',...opacGate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await payment(req,verifyFineLink))));
 app.get('/api/library/opac/state',...opacGate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,async(c,s,ctx)=>{const state=await readLibraryState(c,s);if(!state.settings.opacEnabled)throw fail(403,'Student OPAC is disabled for this school.');return filterOpacState(state,await opacIdentity(c,s,ctx,req.query.memberId));},{staff:false}))));
 app.post('/api/library/opac/actions',...opacGate,wrap(async(req,res)=>res.set('Cache-Control','no-store').json(await transaction(req,async(c,s,ctx)=>{
  const {action,payload,revision,requestId}=req.body||{};if(!['placeHold','accessDigital'].includes(action)||!payload||typeof payload!=='object'||Array.isArray(payload)||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId||''))throw fail(400,'Choose a supported borrower action and unique request ID.');
  const cfg=(await c.query('SELECT opac_enabled,revision,current_date::text AS today FROM public.library_settings WHERE school_id=$1',[s])).rows[0];if(!cfg.opac_enabled)throw fail(403,'Student OPAC is disabled.');const identity=await opacIdentity(c,s,ctx,payload.memberId);if(!identity.memberId)throw fail(403,'Link your authenticated account to a Library member first.');
  const clean=action==='placeHold'?{bookId:payload.bookId,memberId:identity.memberId}:{id:payload.id};const hash=createHash('sha256').update(JSON.stringify({action,payload:clean})).digest('hex');const old=(await c.query('SELECT actor_id,action,request_hash FROM public.library_action_receipts WHERE school_id=$1 AND request_id=$2',[s,requestId])).rows[0];
  if(old&&(old.actor_id!==ctx.userId||old.action!==action||old.request_hash!==hash))throw fail(409,'Request ID already used.');let result={};if(!old){if(Number(cfg.revision)!==revision)throw fail(409,'Library records changed. Reload and retry.');result=await applyLibraryAction(c,s,name(req),action,clean,cfg.today,{...ctx,requestId});await c.query('UPDATE public.library_settings SET revision=revision+1 WHERE school_id=$1',[s]);await c.query('INSERT INTO public.library_action_receipts(school_id,request_id,action,actor_id,request_hash) VALUES($1,$2,$3,$4,$5)',[s,requestId,action,ctx.userId,hash]);await recordActivity(c,s,name(req),'opac:'+action,action,requestId);}
  if(old&&action==='accessDigital'){const resource=(await c.query('SELECT access_url FROM public.library_digital_resources WHERE school_id=$1 AND id=$2',[s,clean.id])).rows[0];if(resource?.access_url)result={accessUrl:resource.access_url};}return{...filterOpacState(await readLibraryState(c,s),identity),...result};
 },{write:true,staff:false}))));
}
