import {fail} from './libraryModel.js';
import {hasFeaturePermission} from './accessCatalog.js';
export const capabilityFeatures={canWaiveFine:['library.fine-waiver','edit'],canDeleteBook:['library','delete'],canEditSettings:['library.settings','edit'],canManageBackup:['library.backup','edit'],canTransferBooks:['library.transfer','edit'],canApprovePO:['library.po-approval','edit'],canExportReports:['library.reports','view'],canCollectFines:['library.fine-collection','edit']};
const roleCodes={school_admin:'school_admin',librarian:'library_librarian',assistant:'library_assistant',student:'student'};
export function requestContext(req){return{userId:req.user.id,personId:req.user.person_id,userRole:req.user.role,isSuperAdmin:req.platformUser?.role==='super_admin'||req.user.role==='super_admin',roleAccess:req.roleAccess};}
export function capabilities(context){return Object.fromEntries(Object.entries(capabilityFeatures).map(([name,[key,action]])=>[name,Boolean(context.isSuperAdmin||hasFeaturePermission(context.roleAccess,key,action))]));}
export function requireCapability(context,name){if(!capabilities(context)[name])throw fail(403,'Your authenticated Library role cannot perform this action.');}
const caps=Object.keys(capabilityFeatures);
const defaultMatrix=()=>({
 super_admin:Object.fromEntries(caps.map(k=>[k,true])),
 school_admin:Object.fromEntries(caps.map(k=>[k,true])),
 librarian:Object.fromEntries(caps.map(k=>[k,true])),
 assistant:Object.fromEntries(caps.map(k=>[k,k==='canCollectFines'||k==='canExportReports'])),
 student:Object.fromEntries(caps.map(k=>[k,false]))
});
export async function readRolePermissions(c,s){
 const rows=(await c.query('SELECT role_code,capability,allowed FROM public.library_role_grants WHERE school_id=$1',[s])).rows;
 const result=defaultMatrix();
 for(const row of rows){const name=Object.entries(roleCodes).find(([,code])=>code===row.role_code)?.[0];if(!name||!Object.hasOwn(result[name],row.capability))continue;result[name][row.capability]=row.allowed===true;}
 result.super_admin=Object.fromEntries(caps.map(k=>[k,true]));
 return result;
}
export async function saveRolePermissions(c,s,input,context){
 if(!input||typeof input!=='object'||Array.isArray(input))throw fail(400,'Invalid role permission matrix.');
 const existing=await readRolePermissions(c,s);if(Object.keys(roleCodes).every(role=>Object.keys(capabilityFeatures).every(cap=>input[role]?.[cap]===existing[role]?.[cap])))return;
 if(!context.isSuperAdmin&&context.userRole!=='school_admin')throw fail(403,'Role configuration requires a school administrator.');
 for(const [name,code] of Object.entries(roleCodes)){const spec=input[name];if(!spec||typeof spec!=='object'||Array.isArray(spec))throw fail(400,'All Library role columns are required.');
  for(const cap of caps){if(typeof spec[cap]!=='boolean')throw fail(400,'Every role capability must be true or false.');await c.query('INSERT INTO public.library_role_grants(school_id,role_code,capability,allowed) VALUES($1,$2,$3,$4) ON CONFLICT(school_id,role_code,capability) DO UPDATE SET allowed=EXCLUDED.allowed',[s,code,cap,spec[cap]]);}
 }
}
export async function opacIdentity(c,s,context,requestedMember){
 const staff=!['student','parent'].includes(context.userRole)&&Boolean(context.isSuperAdmin||hasFeaturePermission(context.roleAccess,'library','view'));
 if(staff&&requestedMember){const row=(await c.query('SELECT id FROM public.library_members WHERE school_id=$1 AND id=$2',[s,requestedMember])).rows[0];if(!row)throw fail(404,'Borrower is unavailable in this school.');return{memberId:Number(row.id),canLookupBorrowers:true};}
 if(context.personId){const matches=(await c.query(`SELECT DISTINCT src.member_id FROM public.library_member_sources src LEFT JOIN "Student" st ON st.id=src.student_id AND st."campusId"=src.school_id LEFT JOIN "Staff" sf ON sf.id=src.person_id AND sf."campusId"=src.school_id WHERE src.school_id=$1 AND ($2=st."userId" OR $2=sf."userId")`,[s,context.personId])).rows;if(matches.length===1)return{memberId:Number(matches[0].member_id),canLookupBorrowers:staff};if(matches.length>1)throw fail(409,'Your ERP account links multiple Library borrowers; correct the member identity links.');}
 return{memberId:null,canLookupBorrowers:staff,message:'Your authenticated ERP account is not linked to a Library member.'};
}
export function filterOpacState(state,identity){
 const memberId=identity.memberId;
 return{revision:state.revision,currentDate:state.currentDate,settings:{...state.settings,autoSmsConfig:undefined,rolePermissions:undefined,branchTransfers:undefined,alertWebhookUrl:undefined,upiConfig:{...state.settings.upiConfig,paymentGatewayUrl:undefined}},books:state.books.map(b=>({...b,copies:b.copies.map(({rfidUid,notes,...copy})=>copy)})),digitalResources:state.digitalResources.map(({accessUrl,...resource})=>({...resource,accessUrl:''})),members:state.members.filter(m=>m.id===memberId),circulations:state.circulations.filter(l=>l.memberId===memberId),reservations:state.reservations.filter(r=>r.memberId===memberId),fines:state.fines.filter(f=>f.memberId===memberId),identity};
}
