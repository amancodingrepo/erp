// Explicit relational columns. No document or browser-backed persistence.
export const definitions={
 books:{fields:{isbn:'text',title:'text!',subtitle:'text',author:'text!',publisher:'text',publishYear:'integer',edition:'text',category:'text',language:'text',callNumber:'text',rackShelf:'text',pages:'integer',price:'money',isReferenceOnly:'boolean',addedDate:'date!',description:'text'},unique:['isbn']},
 copies:{fields:{bookId:'id!',accessionNo:'text!',barcode:'text!',status:'text!',condition:'text!',rackLocation:'text',acquiredDate:'date!',notes:'text'},unique:['accessionNo','barcode'],links:{bookId:'books'}},
 racks:{fields:{rackCode:'text!',rackName:'text!',wingFloor:'text',subjectSection:'text',notes:'text'},unique:['rackCode']},
 shelves:{fields:{rackId:'id!',shelfCode:'text!',shelfLabel:'text!',levelNumber:'integer!',capacity:'integer!',subjectFocus:'text'},unique:['shelfCode'],links:{rackId:'racks'}},
 members:{fields:{cardNo:'text!',name:'text!',email:'text',phone:'text',department:'text',type:'text!',status:'text!',joinedDate:'date!',expiryDate:'date',address:'text'},unique:['cardNo','email']},
 circulations:{fields:{loanNo:'text!',bookId:'id!',accessionNo:'text!',memberId:'id!',issueDate:'date!',dueDate:'date!',returnDate:'date',renewalCount:'integer!',status:'text!',issuedBy:'text!',remarks:'text',batchLabel:'text'},unique:['loanNo'],links:{bookId:'books',memberId:'members'}},
 reservations:{fields:{holdNo:'text!',bookId:'id!',memberId:'id!',requestedDate:'date!',expiryDate:'date',status:'text!',priority:'integer!',notified:'boolean',allocatedCopyId:'id'},unique:['holdNo'],links:{bookId:'books',memberId:'members'}},
 fines:{fields:{fineNo:'text!',memberId:'id!',circulationId:'id',bookTitle:'text',reason:'text!',amount:'money!',overdueDays:'integer',createdDate:'date!',status:'text!',paidDate:'date',paymentMode:'text',receiptNo:'text',notes:'text'},unique:['fineNo','receiptNo'],links:{memberId:'members',circulationId:'circulations'}},
 vendors:{fields:{code:'text!',name:'text!',contactPerson:'text',phone:'text',email:'text',city:'text',gstNo:'text',categories:'text',rating:'money'},unique:['code','gstNo','name']},
 purchaseOrders:{fields:{poNumber:'text!',vendorId:'id!',bookTitle:'text!',author:'text',isbn:'text',category:'text',quantity:'integer!',unitPrice:'money!',orderDate:'date!',expectedDate:'date!',receivedDate:'date',status:'text!',requestedBy:'text!'},unique:['poNumber'],links:{vendorId:'vendors'}},
 bookRequests:{fields:{requestNo:'text!',title:'text!',author:'text',isbn:'text',category:'text',requestType:'text!',requestedByMemberId:'id!',partnerLibrary:'text',requestedDate:'date!',urgency:'text!',status:'text!',estimatedPrice:'money!',linkedPoNumber:'text',notes:'text'},unique:['requestNo'],links:{requestedByMemberId:'members'}},
 serials:{fields:{issn:'text',title:'text!',publisher:'text',category:'text',frequency:'text!',vendorName:'text',annualCost:'money!',startDate:'date!',endDate:'date!',status:'text!'},unique:['issn','title']},
 serialIssues:{fields:{serialId:'id!',issueLabel:'text!',receivedDate:'date!',condition:'text!'},links:{serialId:'serials'}},
 digitalResources:{fields:{code:'text!',title:'text!',author:'text',category:'text',format:'text!',fileSize:'text',licenseSeats:'integer!',activeUsers:'integer!',downloads:'integer!',addedDate:'date!',accessUrl:'text!'},unique:['code','accessUrl']},
 maintenanceTickets:{fields:{ticketNo:'text!',bookId:'id!',accessionNo:'text!',issueType:'text!',vendorName:'text',sentDate:'date!',expectedReturnDate:'date!',estimatedCost:'money!',status:'text!',notes:'text'},unique:['ticketNo'],links:{bookId:'books'}},
 auditSessions:{fields:{auditCode:'text!',title:'text!',section:'text',startedDate:'date!',completedDate:'date',auditor:'text!',status:'text!'},unique:['auditCode']},
 auditItems:{fields:{sessionId:'id!',accessionNo:'text!',bookTitle:'text!',rackLocation:'text',expectedStatus:'text!',auditStatus:'text!',checkedAt:'date',note:'text'},links:{sessionId:'auditSessions'}},
 seats:{fields:{seatCode:'text!',zone:'text!',hasPower:'boolean',status:'text!',memberId:'id',checkInTime:'text'},unique:['seatCode'],links:{memberId:'members'}},
 policies:{fields:{memberType:'text!',maxBooks:'integer!',loanDays:'integer!',maxRenewals:'integer!'},unique:['memberType']}
};
export const snake=s=>s.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
export const table=k=>'library_'+snake(k);
export const enums={
 'copies.status':['Available','Issued','Reserved','Repair','Lost'],'copies.condition':['Good','Fair','Repair','Damaged','Lost'],
 'members.type':['Student','Faculty','Staff','Researcher'],'members.status':['Active','Suspended','Expired'],
 'circulations.status':['Issued','Overdue','Returned','Lost'],'reservations.status':['Waiting','Ready','Fulfilled','Cancelled','Expired'],
 'fines.status':['Unpaid','Paid','Waived'],'fines.reason':['Late Return','Damaged Book','Lost Book','Card Replacement','Other'],'fines.paymentMode':['Cash','UPI','Card','Payroll / Fee'],
 'purchaseOrders.status':['Requested','Approved','Ordered','Received','Cancelled'],
 'serials.frequency':['Daily','Weekly','Bi-Weekly','Monthly','Quarterly'],'serials.status':['Active','Expiring Soon','Expired'],'serialIssues.condition':['Good','Missing Supplement','Damaged'],
 'digitalResources.format':['PDF E-Book','EPUB','Research Paper','Video Course','Audiobook'],
 'maintenanceTickets.issueType':['Spine Binding','Torn Pages','Water Damage','Cover Replacement','Weeding Review'],'maintenanceTickets.status':['In Queue','At Bindery','Completed','Weeded'],
 'bookRequests.requestType':['Purchase Suggestion','Inter-Library Loan'],'bookRequests.urgency':['Normal','High','Course Reserve'],'bookRequests.status':['Pending Review','Approved for PO','Borrowed via ILL','Fulfilled','Declined'],
 'auditSessions.status':['In Progress','Completed'],'auditItems.auditStatus':['Pending','Verified','Missing','Damaged'],'seats.zone':['Silent Study','Reference Hall','Digital Cubicle'],'seats.status':['Available','Occupied','Reserved','Maintenance'],'policies.memberType':['Student','Faculty','Staff','Researcher']
};
export const fail=(status,message)=>Object.assign(new Error(message),{status});
export function values(key,payload){
 const fields=definitions[key]?.fields;if(!fields||!payload||typeof payload!=='object'||Array.isArray(payload))throw fail(400,'Invalid library record.');
 const out={};for(const [field,spec] of Object.entries(fields)){
  let v=payload[field];const type=spec.replace('!',''),required=spec.endsWith('!');
  if(v===undefined||v===null||v===''){if(required)throw fail(400,field+' is required.');out[field]=type==='text'&&!enums[key+'.'+field]?'':null;continue;}
  if(type==='text'){if(typeof v!=='string'||v.trim().length>10000)throw fail(400,'Invalid '+field);v=v.trim();if(required&&!v)throw fail(400,field+' is required.');}
  if(['integer','money','id'].includes(type)){if(typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0)throw fail(400,'Invalid '+field);v=Number(v);if(type!=='money'&&!Number.isSafeInteger(v))throw fail(400,'Invalid '+field);if(type==='id'&&v<=0)throw fail(400,'Invalid '+field);if(type==='money'&&(v>999999999999||Math.abs(v*100-Math.round(v*100))>0.00001))throw fail(400,'Enter an amount with at most two decimal places.');}
  if(type==='boolean'&&typeof v!=='boolean')throw fail(400,'Invalid '+field);
  if(type==='date'){const dt=new Date(v+'T00:00:00Z');if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==v)throw fail(400,'Invalid '+field);}
  if(enums[key+'.'+field]&&!enums[key+'.'+field].includes(v))throw fail(400,'Invalid '+field);
  out[field]=v;
 }
 return out;
}
