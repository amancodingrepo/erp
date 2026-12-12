import {createHash} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import net from 'node:net';
import {readFinalSettings} from './libraryFinalCore.js';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const digest=s=>createHash('sha256').update(s).digest('hex');
const dateDelta=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
const privateIp=ip=>net.isIP(ip)===4 ? /^(0\.|10\.|127\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.(18|19)\.|22[4-9]\.|23\d\.|24\d\.|25[0-5]\.)/.test(ip) : !net.isIP(ip)||ip==='::'||ip==='::1'||/^(f[cd]|fe[89ab])/i.test(ip)||ip.toLowerCase().startsWith('::ffff:');

function secret(s,key,env=process.env){return env['LIBRARY_'+s.replaceAll('-','').toUpperCase()+'_'+key]||env['LIBRARY_'+key]||'';}
function required(s,key,env){const value=secret(s,key,env);if(!value)throw fail(409,'Configure the server-side '+key+' credential before using this provider.');return value;}
export function normalizePhone(raw){const phone=String(raw||'').replace(/[\s()-]/g,'');if(!/^\+?[1-9]\d{7,14}$/.test(phone))throw fail(400,'Save a valid international recipient phone number.');return phone.startsWith('+')?phone:'+'+phone;}

async function remoteJson(url,options={},fetcher=fetch){
 let response;try{response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw fail(502,'Provider request failed or timed out; verify provider status before retrying.');}
 const text=await response.text();if(text.length>2_000_000)throw fail(502,'Provider response is too large.');
 let data;try{data=JSON.parse(text);}catch{throw fail(502,'Provider returned an invalid response.');}
 if(!response.ok)throw fail(502,'Provider rejected the request (HTTP '+response.status+'). Check the server-side provider configuration.');
 return data;
}

async function approvedWebhook(s,url,env){
 let parsed;try{parsed=new URL(url);}catch{throw fail(409,'Save the real HTTPS delivery webhook URL.');}
 const allowed=required(s,'ALERT_WEBHOOK_ALLOWLIST',env).split(',').map(x=>x.trim()).filter(Boolean);
 if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.hash||!allowed.includes(parsed.href))throw fail(409,'The saved webhook must match the server delivery allowlist.');
 const addresses=await lookup(parsed.hostname,{all:true});if(!addresses.length||addresses.some(x=>privateIp(x.address)))throw fail(400,'The delivery webhook must resolve to a public address.');
 return parsed.href;
}

function templateVariables(row,settings){
 return{member:row.memberName,memberName:row.memberName,name:row.memberName,book:row.bookTitle,bookTitle:row.bookTitle,title:row.bookTitle,dueDate:row.dueDate,loanNo:row.loanNo,daysLate:String(row.daysLate||0),daysOverdue:String(row.daysLate||0),library:settings.libraryName,libraryName:settings.libraryName};
}
export function renderMessage(template,variables){
 const result=String(template||'').replace(/\{\{?([A-Za-z][A-Za-z0-9_]*)\}?\}/g,(full,key)=>Object.hasOwn(variables,key)?String(variables[key]??''):full);
 if(!result.trim()||/\{\{?[A-Za-z][A-Za-z0-9_]*\}?\}/.test(result)||result.length>4000)throw fail(400,'Save a nonempty reminder template using supported placeholders.');return result;
}

export async function previewMessages(c,s,{loanId,circulationId,targetMemberType='All',includeAllOverdue=false}={}){
 if(!['All','Student','Faculty','Staff','Researcher'].includes(targetMemberType)||typeof includeAllOverdue!=='boolean')throw fail(400,'Choose a valid message audience and overdue mode.');
 const settings=await readFinalSettings(c,s),cfg=settings.autoSmsConfig;
 const clock=(await c.query("SELECT (now() AT TIME ZONE COALESCE(NULLIF(timezone,''),'Asia/Kolkata'))::date::text AS date FROM \"Campus\" WHERE id=$1",[s])).rows[0];
 if(!clock)throw fail(404,'School was not found.');
 const today=clock.date,day=new Date(today+'T12:00:00Z').getUTCDay();
 if(cfg.excludeSundaysAndHolidays&&((settings.excludeSundays&&day===0)||settings.holidays.some(h=>h.date===today)))return{items:[],count:0,summary:{eligible:0},message:'No reminders on a configured weekly off or holiday.'};
 const target=loanId??circulationId??null;if(target!==null&&(!Number.isSafeInteger(Number(target))||Number(target)<=0))throw fail(400,'Invalid circulation record.');
 const rows=(await c.query(`SELECT l.id AS "loanId",l.member_id AS "memberId",l.loan_no AS "loanNo",l.due_date::text AS "dueDate",m.name AS "memberName",m.type AS "audienceType",m.phone,b.title AS "bookTitle" FROM public.library_circulations l JOIN public.library_members m ON m.school_id=l.school_id AND m.id=l.member_id JOIN public.library_books b ON b.school_id=l.school_id AND b.id=l.book_id WHERE l.school_id=$1 AND l.status IN ('Issued','Overdue') AND ($2::bigint IS NULL OR l.id=$2) ORDER BY l.id LIMIT 5000`,[s,target])).rows;
 const items=[];
 for(const row of rows){if(targetMemberType!=='All'&&row.audienceType!==targetMemberType)continue;const rule=cfg.audiences[row.audienceType];if(!rule?.enabled)continue;
  const remaining=dateDelta(row.dueDate,today),late=-remaining;
  const triggerType=remaining>0&&remaining===rule.sendBeforeDueDays?'Before Due':remaining===0&&rule.sendOnDueDate?'Due Today':late>0&&(includeAllOverdue||rule.overdueRepeatDays.includes(late))?'Overdue':null;
  if(!triggerType&&target===null)continue;if(target!==null&&late<=0)continue;
  const actualTrigger=triggerType||'Overdue',data={...row,daysLate:Math.max(0,late)},message=renderMessage(actualTrigger==='Overdue'?rule.templateOverdue:rule.templateBeforeDue,templateVariables(data,settings));
  for(const channel of cfg.channel==='SMS + WhatsApp'?['SMS','WhatsApp']:[cfg.channel])items.push({...data,id:'preview-'+row.loanId+'-'+channel,channel,triggerType:actualTrigger,triggerDate:today,message,status:'Previewed',sentAt:today,phone:row.phone});
 }
 return{items,count:items.length,summary:{eligible:items.length},message:'Database reminder preview; no messages sent.'};
}

async function providerConfig(s,settings,channel,env){
 const cfg=settings.autoSmsConfig,p=cfg.provider;
 if(p==='ERP Webhook')await approvedWebhook(s,settings.alertWebhookUrl,env);
 else if(p==='Twilio'){required(s,'TWILIO_ACCOUNT_SID',env);required(s,'TWILIO_AUTH_TOKEN',env);required(s,channel==='WhatsApp'?'TWILIO_WHATSAPP_FROM':'TWILIO_FROM',env);if(channel==='WhatsApp')required(s,'TWILIO_CONTENT_SID',env);}
 else if(p==='MSG91'){if(channel!=='SMS')throw fail(409,'MSG91 SMS cannot send the selected WhatsApp channel.');required(s,'MSG91_AUTH_KEY',env);if(!cfg.dltTemplateId)throw fail(409,'Save the approved MSG91 template ID.');}
 else if(p==='Fast2SMS'){if(channel!=='SMS')throw fail(409,'Fast2SMS requires SMS channel.');required(s,'FAST2SMS_API_KEY',env);if(!cfg.senderId||!cfg.dltTemplateId)throw fail(409,'Save the approved sender and DLT template IDs.');}
 else if(p==='WhatsApp Cloud'){if(channel!=='WhatsApp')throw fail(409,'WhatsApp Cloud requires WhatsApp channel.');required(s,'WHATSAPP_TOKEN',env);required(s,'WHATSAPP_PHONE_ID',env);required(s,'WHATSAPP_GRAPH_VERSION',env);required(s,'WHATSAPP_TEMPLATE_LANGUAGE',env);if(!cfg.whatsappTemplateName)throw fail(409,'Save the approved WhatsApp template name.');}
 else throw fail(409,'Choose a configured delivery provider.');
}

export async function dispatchMessages(){
 throw fail(409,'Email/SMS delivery is not configured for this library. No reminder was sent.');
}

export async function sendProviderMessage(s,settings,row,{env=process.env,fetcher=fetch}={}){
 await providerConfig(s,settings,row.channel,env);const cfg=settings.autoSmsConfig,to=normalizePhone(row.recipient),key=digest(s+':'+row.id),variables=templateVariables(row,settings);
 const parameters=(secret(s,'MESSAGE_TEMPLATE_PARAMETERS',env)||'').split(',').map(x=>x.trim()).filter(Boolean).map(k=>{if(!Object.hasOwn(variables,k))throw fail(409,'Unknown server template parameter mapping.');return String(variables[k]??'');});
 let data,id;
 if(cfg.provider==='ERP Webhook'){
  const url=await approvedWebhook(s,settings.alertWebhookUrl,env);
  data=await remoteJson(url,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key,...(secret(s,'ALERT_WEBHOOK_TOKEN',env)?{Authorization:'Bearer '+secret(s,'ALERT_WEBHOOK_TOKEN',env)}:{})},body:JSON.stringify({idempotencyKey:key,schoolId:s,channel:row.channel,phone:to,message:row.message,loanNo:row.loanNo})},fetcher);
  if(data.accepted!==true||typeof data.messageId!=='string'||!data.messageId)throw fail(502,'Delivery webhook did not confirm acceptance with a message ID.');id=data.messageId;
 }else if(cfg.provider==='Twilio'){
  const sid=required(s,'TWILIO_ACCOUNT_SID',env);if(!/^AC[a-fA-F0-9]{32}$/.test(sid))throw fail(409,'Invalid Twilio Account SID.');
  const body=new URLSearchParams({To:row.channel==='WhatsApp'?'whatsapp:'+to:to,From:required(s,row.channel==='WhatsApp'?'TWILIO_WHATSAPP_FROM':'TWILIO_FROM',env)});
  if(row.channel==='WhatsApp'){body.set('ContentSid',required(s,'TWILIO_CONTENT_SID',env));body.set('ContentVariables',JSON.stringify(Object.fromEntries(parameters.map((v,i)=>[String(i+1),v]))));}else body.set('Body',row.message);
  data=await remoteJson('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+required(s,'TWILIO_AUTH_TOKEN',env)).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body},fetcher);
  if(!data.sid||['failed','undelivered'].includes(data.status))throw fail(502,'Twilio did not accept this message.');id=data.sid;
 }else if(cfg.provider==='Fast2SMS'){
  if(!/^\+91\d{10}$/.test(to))throw fail(400,'Fast2SMS requires a saved Indian international number.');
  data=await remoteJson('https://www.fast2sms.com/dev/bulkV2',{method:'POST',headers:{authorization:required(s,'FAST2SMS_API_KEY',env),'Content-Type':'application/json'},body:JSON.stringify({route:'dlt_manual',sender_id:cfg.senderId,template_id:cfg.dltTemplateId,...(secret(s,'FAST2SMS_ENTITY_ID',env)?{entity_id:secret(s,'FAST2SMS_ENTITY_ID',env)}:{}),message:row.message,numbers:to.slice(3)})},fetcher);
  if(data.return!==true||!data.request_id)throw fail(502,'Fast2SMS did not accept this message.');id=data.request_id;
 }else if(cfg.provider==='MSG91'){
  const vars=Object.fromEntries(parameters.map((v,i)=>['VAR'+(i+1),v]));
  data=await remoteJson('https://control.msg91.com/api/v5/flow/',{method:'POST',headers:{authkey:required(s,'MSG91_AUTH_KEY',env),'Content-Type':'application/json'},body:JSON.stringify({template_id:cfg.dltTemplateId,short_url:'0',recipients:[{mobiles:to.slice(1),...vars}]})},fetcher);
  if(data.type!=='success'||!data.message)throw fail(502,'MSG91 did not accept this message.');id=data.request_id||data.message;
 }else{
  const phoneId=required(s,'WHATSAPP_PHONE_ID',env),version=required(s,'WHATSAPP_GRAPH_VERSION',env);if(!/^\d+$/.test(phoneId)||!/^v\d+\.\d+$/.test(version))throw fail(409,'Invalid WhatsApp server endpoint configuration.');
  data=await remoteJson('https://graph.facebook.com/'+version+'/'+phoneId+'/messages',{method:'POST',headers:{Authorization:'Bearer '+required(s,'WHATSAPP_TOKEN',env),'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:to.slice(1),type:'template',template:{name:cfg.whatsappTemplateName,language:{code:required(s,'WHATSAPP_TEMPLATE_LANGUAGE',env)},...(parameters.length?{components:[{type:'body',parameters:parameters.map(text=>({type:'text',text}))}]}:{})}})},fetcher);
  id=data.messages?.[0]?.id;if(!id)throw fail(502,'WhatsApp did not accept this message.');
 }
 return{providerId:String(id).slice(0,500),status:'Dispatched',message:'Provider accepted the message. Delivery is not yet confirmed.'};
}

export async function testMessageGateway(){
 throw fail(409,'Email/SMS delivery is not configured for this library. No reminder was sent.');
}

function razorpayAuth(s,env){return'Basic '+Buffer.from(required(s,'RAZORPAY_KEY_ID',env)+':'+required(s,'RAZORPAY_KEY_SECRET',env)).toString('base64');}
function toPaise(value){const n=Number(value),p=Math.round(n*100);if(!Number.isFinite(n)||n<=0||!Number.isSafeInteger(p)||Math.abs(n*100-p)>0.00001)throw fail(409,'The database fine must have a positive valid currency amount.');return p;}
function paymentReference(s,fineId,amount){return'lib-'+digest(s+':'+fineId+':'+amount).slice(0,36);}
export function buildAuthoritativeUpi(settings,amount,reference){const u=settings.upiConfig;if(!u?.enabled||!u.upiVpa||!u.payeeName)throw fail(409,'Save and enable the real school UPI account first.');return'upi://pay?'+new URLSearchParams({pa:u.upiVpa,pn:u.payeeName,am:(amount/100).toFixed(2),cu:'INR',tn:'Library Fine '+reference}).toString();}

export async function createFineLink(c,s,fineId,context={}){
 if(!Number.isSafeInteger(Number(fineId))||Number(fineId)<=0)throw fail(400,'Choose a saved fine.');
 const fine=(await c.query('SELECT id,fine_no,status,amount FROM public.library_fines WHERE school_id=$1 AND id=$2 FOR UPDATE',[s,fineId])).rows[0];
 if(!fine)throw fail(404,'Fine was not found in this school.');if(fine.status!=='Unpaid')throw fail(409,'Fine is already settled.');
 const settings=await readFinalSettings(c,s),u=settings.upiConfig,amount=toPaise(fine.amount);if(!u?.enabled)throw fail(409,'Enable and save the real payment configuration first.');
 let saved=(await c.query("SELECT * FROM public.library_payment_links WHERE school_id=$1 AND fine_id=$2 AND status='Created' FOR UPDATE",[s,fine.id])).rows[0];
 if(saved&&Number(saved.amount_paise)!==amount)throw fail(409,'The existing payment link amount differs from the fine; cancel it with the provider before creating another.');
 if(saved)return{paymentLinkUrl:saved.payment_url,paymentLinkId:saved.provider_link_id,liveGateway:saved.provider==='Razorpay Link'?'razorpay':'upi',note:'Existing database payment link loaded.'};
 let url,providerId=null;
 if(u.paymentGatewayProvider==='Direct UPI VPA')url=buildAuthoritativeUpi(settings,amount,fine.fine_no);
 else{
  const env=context.env||process.env,authorization=razorpayAuth(s,env),reference=paymentReference(s,fine.id,amount),fetcher=context.fetcher||fetch;
  // Stable reference recovers a remote link after an uncertain network/DB commit.
  const existing=await remoteJson('https://api.razorpay.com/v1/payment_links?reference_id='+encodeURIComponent(reference),{headers:{Authorization:authorization}},fetcher);
  const candidates=(existing.payment_links||existing.items||[]).filter(x=>x.reference_id===reference);
  if(candidates.length>1)throw fail(409,'Multiple gateway links require administrator reconciliation.');
  const data=candidates[0]||await remoteJson('https://api.razorpay.com/v1/payment_links',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({amount,currency:'INR',accept_partial:false,reference_id:reference,description:'Library fine '+fine.fine_no,notify:{sms:false,email:false},notes:{schoolId:s,fineId:String(fine.id)}})},fetcher);
  if(!/^plink_[A-Za-z0-9]+$/.test(data.id||'')||data.currency!=='INR'||Number(data.amount)!==amount||data.reference_id!==reference||data.notes?.schoolId!==s||String(data.notes?.fineId)!==String(fine.id))throw fail(502,'Gateway link did not match this school fine.');
  let parsed;try{parsed=new URL(data.short_url);}catch{}if(!parsed||parsed.protocol!=='https:')throw fail(502,'Gateway returned an invalid payment URL.');
  providerId=data.id;url=parsed.href;
 }
 saved=(await c.query(`INSERT INTO public.library_payment_links(school_id,fine_id,provider,provider_link_id,payment_url,amount_paise) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[s,fine.id,u.paymentGatewayProvider,providerId,url,amount])).rows[0];
 return{paymentLinkUrl:url,paymentLinkId:providerId,liveGateway:providerId?'razorpay':'upi',note:providerId?'Gateway payment link saved.':'UPI link saved; counter verification is required for direct UPI.'};
}

export async function verifyFineLink(c,s,fineId,context={}){
 if(!Number.isSafeInteger(Number(fineId))||Number(fineId)<=0)throw fail(400,'Choose a saved fine.');
 const fine=(await c.query('SELECT * FROM public.library_fines WHERE school_id=$1 AND id=$2 FOR UPDATE',[s,fineId])).rows[0];if(!fine)throw fail(404,'Fine was not found in this school.');
 const row=(await c.query("SELECT * FROM public.library_payment_links WHERE school_id=$1 AND fine_id=$2 ORDER BY id DESC LIMIT 1 FOR UPDATE",[s,fine.id])).rows[0];if(!row)throw fail(409,'Generate a payment link first.');
 if(row.status==='Paid'&&fine.status==='Paid')return{paid:true,statusText:'This gateway payment is already verified.'};
 if(row.provider!=='Razorpay Link')throw fail(409,'Direct UPI cannot be verified automatically. An authorized cashier must confirm the actual transaction at the counter.');
 if(fine.status!=='Unpaid')throw fail(409,'Fine was settled separately; reconcile the gateway link before continuing.');
 const env=context.env||process.env,fetcher=context.fetcher||fetch,authorization=razorpayAuth(s,env),headers={Authorization:authorization};
 if(!/^plink_[A-Za-z0-9]+$/.test(row.provider_link_id||''))throw fail(409,'Saved gateway identity is invalid.');
 const data=await remoteJson('https://api.razorpay.com/v1/payment_links/'+row.provider_link_id,{headers},fetcher),amount=toPaise(fine.amount);
 if(data.id!==row.provider_link_id||data.currency!=='INR'||Number(data.amount)!==amount||Number(row.amount_paise)!==amount||data.reference_id!==paymentReference(s,fine.id,amount)||data.notes?.schoolId!==s||String(data.notes?.fineId)!==String(fine.id))throw fail(409,'Gateway evidence does not match this school, fine or amount.');
 if(data.status!=='paid'||Number(data.amount_paid)!==amount){if(['cancelled','expired'].includes(data.status))await c.query('UPDATE public.library_payment_links SET status=$3 WHERE school_id=$1 AND id=$2',[s,row.id,data.status==='cancelled'?'Cancelled':'Expired']);return{paid:false,statusText:'Gateway reports payment '+String(data.status||'pending')+'.'};}
 const candidates=(data.payments||[]).filter(x=>x.status==='captured'&&Number(x.amount)===amount);if(candidates.length!==1)throw fail(409,'Gateway payment requires reconciliation; no single captured full payment was found.');
 const paymentId=candidates[0].payment_id||candidates[0].id;if(!/^pay_[A-Za-z0-9]+$/.test(paymentId||''))throw fail(409,'Gateway payment identity is missing.');
 const payment=await remoteJson('https://api.razorpay.com/v1/payments/'+paymentId,{headers},fetcher);
 if(payment.id!==paymentId||payment.status!=='captured'||payment.currency!=='INR'||Number(payment.amount)!==amount||payment.refunded||Number(payment.amount_refunded||0)!==0)throw fail(409,'Captured payment evidence is inconsistent or refunded.');
 await c.query("UPDATE public.library_payment_links SET status='Paid',provider_payment_id=$3,paid_at=now() WHERE school_id=$1 AND id=$2",[s,row.id,paymentId]);
 await c.query("UPDATE public.library_fines SET status='Paid',paid_date=current_date,payment_mode='UPI',receipt_no=$3,updated_at=now() WHERE school_id=$1 AND id=$2 AND status='Unpaid'",[s,fine.id,'RZP-'+paymentId]);
 return{paid:true,statusText:'Captured gateway payment verified and saved once.'};
}

export async function processMessageOutbox(c,s,dependencies={}){
 const settings=await readFinalSettings(c,s);let processed=0;
 for(let n=0;n<25;n++){
  await c.query('BEGIN');let row;
  try{
   // An expired Sending lease is deliberately not resent: a crash may follow provider acceptance.
   await c.query("UPDATE public.library_message_outbox SET status='Failed',error_message='Dispatch outcome uncertain; inspect provider before retrying.',lease_until=NULL WHERE school_id=$1 AND status='Sending' AND lease_until<now()",[s]);
   row=(await c.query(`SELECT o.*,m.name AS "memberName",l.loan_no AS "loanNo",l.due_date::text AS "dueDate",b.title AS "bookTitle" FROM public.library_message_outbox o JOIN public.library_members m ON m.school_id=o.school_id AND m.id=o.member_id JOIN public.library_circulations l ON l.school_id=o.school_id AND l.id=o.loan_id JOIN public.library_books b ON b.school_id=l.school_id AND b.id=l.book_id WHERE o.school_id=$1 AND o.status='Pending' ORDER BY o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,[s])).rows[0];
   if(!row){await c.query('COMMIT');break;}
   await c.query("UPDATE public.library_message_outbox SET status='Sending',attempts=attempts+1,lease_until=now()+interval '2 minutes' WHERE school_id=$1 AND id=$2",[s,row.id]);await c.query('COMMIT');
  }catch(error){await c.query('ROLLBACK');throw error;}
  let outcome,error;
  try{if(!settings.autoSmsConfig.masterEnabled)throw fail(409,'Messaging was disabled after queuing.');if(settings.autoSmsConfig.provider!==row.provider)throw fail(409,'Saved provider changed after queuing. Reconcile the pending message.');outcome=await sendProviderMessage(s,settings,{...row,daysLate:Math.max(0,dateDelta(new Date().toISOString().slice(0,10),row.dueDate))},dependencies);}catch(e){error=e;}
  if(error)await c.query("UPDATE public.library_message_outbox SET status='Failed',error_message=$3,lease_until=NULL WHERE school_id=$1 AND id=$2 AND status='Sending'",[s,row.id,String(error.message).slice(0,500)]);
  else await c.query("UPDATE public.library_message_outbox SET status='Dispatched',provider_id=$3,sent_at=now(),error_message=NULL,lease_until=NULL WHERE school_id=$1 AND id=$2 AND status='Sending'",[s,row.id,outcome.providerId]);
  processed++;
 }
 return processed;
}

export function startLibraryScheduler({listSchools,connectSchool,intervalMs=30000,onError=()=>{}}){
 let running=false;
 const tick=async()=>{if(running)return;running=true;try{
  for(const s of await listSchools()){
   let c;try{c=await connectSchool(s);await c.query('BEGIN');const initialized=await c.query('SELECT school_id FROM public.library_settings WHERE school_id=$1 FOR UPDATE',[s]);if(!initialized.rowCount){await c.query('COMMIT');continue;}
    const due=(await c.query(`SELECT sms_enabled AND (sms_last_run_at IS NULL OR (sms_last_run_at AT TIME ZONE COALESCE(NULLIF(sc.timezone,''),'Asia/Kolkata'))::date < (now() AT TIME ZONE COALESCE(NULLIF(sc.timezone,''),'Asia/Kolkata'))::date) AND sms_send_time <= (now() AT TIME ZONE COALESCE(NULLIF(sc.timezone,''),'Asia/Kolkata'))::time AS due FROM public.library_settings cfg JOIN "Campus" sc ON sc.id=cfg.school_id WHERE cfg.school_id=$1`,[s])).rows[0]?.due;
    if(due)await dispatchMessages(c,s);await c.query('COMMIT');await processMessageOutbox(c,s);
   }catch(error){if(c)await c.query('ROLLBACK').catch(()=>{});onError(error,s);}finally{if(c)c.release();}
  }
 }catch(error){onError(error);}finally{running=false;}};
 const timer=setInterval(()=>{void tick();},intervalMs);timer.unref();return{tick,stop:()=>clearInterval(timer)};
}
