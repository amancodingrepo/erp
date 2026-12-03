// Navigation metadata only. Payroll records and calculation hashes stay on the server.
export const validCorrectionMonth=value=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(value||'');
export const validCorrectionDate=value=>/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(value||'')&&Number.isFinite(new Date(value+'T00:00:00Z').getTime())&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function correctionHref(page,values={}){
 const query=new URLSearchParams({module:'Employee Payroll',payrollPage:page});
 for(const [key,value] of Object.entries(values))if(value!==null&&value!==undefined&&value!=='')query.set(key,String(value));
 return '/?'+query;
}
function policySection(message){
 if(/\bctc_/.test(message))return 'ctc';
 if(/professional.tax|\bpt_|\bpt\b/i.test(message))return 'professional-tax';
 if(/income|tds|tax slabs|cess|rebate|standard_deduction/i.test(message))return 'income-tax';
 if(/lwf|welfare/i.test(message))return 'lwf';
 if(/\b(?:pf|esi)|_pf|_esi/i.test(message))return 'pf-esi';
 if(/loan|emi/i.test(message))return 'loans';
 if(/bonus/i.test(message))return 'bonus';
 if(/gratuity/i.test(message))return 'gratuity';
 if(/ctc/i.test(message))return 'ctc';
 return 'salary-rules';
}
export function payrollCorrectionActions(issue,{staff=[],month}={}){
 const message=String(issue?.error||issue?.message||''),person=staff.find(row=>row.id===issue?.staff_id),staffId=person?.id;
 const employeeName=person?.label||issue?.name;
 const failedDate=(employeeName?message.split(employeeName).join(''):message).match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0];
 const date=validCorrectionDate(failedDate)?failedDate:validCorrectionMonth(month)?month+'-01':null;
 const period=date?.slice(0,7)||month;
 const context={payrollStaff:staffId,payrollMonth:validCorrectionMonth(period)?period:null,payrollDate:date};
 const local=(command,label)=>({command,label});
 const page=(name,label,extra={},feature=name)=>({href:correctionHref(name,{...context,...extra}),label,feature});
 const settings=section=>page('settings','Open '+({'pf-esi':'PF / ESI','professional-tax':'Professional Tax',lwf:'Labour Welfare Fund','income-tax':'Income Tax',loans:'Salary Loan',ctc:'CTC','salary-rules':'Salary Rules',bonus:'Bonus',gratuity:'Gratuity'}[section])+' settings',{payrollSetting:section});
 const employee=()=>staffId?[page('days','Configure this employee',{payrollFix:'employee'})]:[local('employees','Review employee selection')];
 const salary=()=>staffId?[page('salary','Correct salary for '+period)]:[local('employees','Review employee selection')];
 const override=()=>staffId?[page('days','Review paid days / overtime',{payrollFix:'override'})]:[local('employees','Review employee selection')];
 const profile=field=>person?.person_id?[{href:'/?'+new URLSearchParams({module:'My Branch',branchPage:'Manage Staff',staffPerson:person.person_id,staffField:field==='employment'?'joiningDate':field}),label:'Correct employee '+({joiningDate:'joining date',employeeCode:'code',gender:'gender',employment:'employment dates'}[field]),feature:'branch.staff',absoluteFeature:true}]:employee();
 if(/^(?:Record an employee code|Record joining date|Record employee gender)/.test(message))return profile(message.startsWith('Record an employee code')?'employeeCode':message.startsWith('Record joining date')?'joiningDate':'gender');
 if(/^Outside recorded employment period/.test(message))return [local('period','Choose a payroll period within employment'),...profile('employment')];
 if(/^Attendance is missing/.test(message))return [...(person?.person_id?[{href:'/?'+new URLSearchParams({module:'Attendance',attendancePerson:person.person_id,attendanceType:person.person_type==='teacher'?'teacher':'staff',attendanceDate:date||''}),label:'Review full month attendance ('+period+')',feature:'attendance.register',absoluteFeature:true}]:[]),...override()];
 if(/^(?:Paid days exceed|Enter .*paid.days)/i.test(message))return override();
 if(/^(?:No salary revision|Salary must|Choose Gross or CTC|Choose Monthly or Daily|This CTC cannot)/.test(message))return [...salary(),settings('ctc')];
 if(/^(?:Configure salary days|Set employee eligibility|Record continuing ESI|Enable overtime for this employee)/.test(message))return employee();
 if(/^Attendance mapping|^Multiple attendance mappings/.test(message))return [page('mappings','Correct attendance mappings')];
 if(/^Basic and assigned earnings/.test(message))return [page('salary-components','Review this employee’s assigned salary components',{},'settings'),...salary()];
 if(/^(?:An adjustment component|Monthly adjustments|Non-loan deductions)/.test(message))return [...(staffId?[page('earning-deduction','Review this employee’s earnings / deductions',{},'salary')]:employee()),page('salary-components','Review assigned salary components',{},'settings')];
 if(/^Loan .*(?:currency|Reconcile)/i.test(message)||issue?.loan_id||issue?.reference)return [page('loans','Review this loan and EMI',{payrollLoan:issue.loan_id,payrollLoanReference:issue.reference||message.match(/^Loan (.+) (?:has no verified approval currency|is in [A-Z]{3} but payroll is in [A-Z]{3})\./)?.[1]})];
 if(/^(?:Leave |A leave |Assign .*leave|Configure .*leave|Choose a saved leave|Save valid leave|Review paid days|Paid leave|Mapped attendance)/i.test(message))return [...(staffId?[page('days','Review employee leave policy',{payrollFix:'leave'})]:employee()),...override()];
 if(/^Assign an active wage skill/.test(message))return [page('settings','Assign this employee’s wage skill',{payrollSetting:'salary-rules',payrollWage:'employees'})];
 if(/^(?:Configure|No saved payroll policy|Save an explicit|Choose LWF|Professional.tax slabs|Choose a saved government|Choose an active wage|Set a positive minimum wage|A valid salary.days|No payable working dates|A calculation denominator|Basic percentage|Set up Basic|Enabled tax slabs)/i.test(message))return [settings(policySection(message)),...(/denominator|working dates/i.test(message)?employee():[])];
 if(/^(?:Professional tax follows|TDS follows|Blank income.tax)/.test(message))return [...employee(),settings(policySection(message))];
 if(/locked|already .*draft|already .*payroll|overtime choice|include.overtime/i.test(message))return [local('employees','Review selected employees and existing payroll'),local('period','Choose another payroll month')];
 if(/stale|changed|preview|recalculate|review hash/i.test(message))return [local('refresh','Refresh saved data and preview again')];
 if(/permission|role|not allowed|not belong|forbidden|same.origin/i.test(message))return [local('help','Show access and correction guidance')];
 return [local('refresh','Retry with refreshed payroll data'),local('help','Show correction guidance')];
}
