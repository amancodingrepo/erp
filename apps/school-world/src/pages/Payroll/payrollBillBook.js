import { appLocale } from "../../school-locale.js";
const escapeHtml=value=>String(value??'—').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const cents=value=>{
  const match=/^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if(!match)return null;
  const [,sign,whole,fraction='']=match;
  return BigInt(sign+whole+fraction.padEnd(2,'0'));
};
const format=value=>{
  if(value===null)return '—';
  const absolute=value<0n?-value:value;
  return (value<0n?'−':'')+(absolute/100n).toLocaleString(appLocale())+'.'+String(absolute%100n).padStart(2,'0');
};

export function payrollBillBookHtml({run,schoolName,entries}){
  const fields=['gross','deductions','net'];
  const totals=new Map();
  const rows=entries.map(entry=>{
    const currency=entry.currency||'—';
    if(!totals.has(currency))totals.set(currency,[0n,0n,0n]);
    const group=totals.get(currency);
    const values=fields.map((field,index)=>{
      const value=cents(entry[field]);
      group[index]=group[index]===null||value===null?null:group[index]+value;
      return format(value);
    });
    return [entry.employee_code,entry.employee_name,currency,entry.paid_days,...values];
  });
  const cells=values=>values.map(value=>`<td>${escapeHtml(value)}</td>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Payroll Bill Book</title><style>
body{font:14px system-ui,sans-serif;color:#163254;margin:32px auto;padding:0 20px;max-width:1100px}
h1{margin-bottom:4px}p{margin:4px 0 16px}table{width:100%;border-collapse:collapse}
th,td{padding:9px;border:1px solid #d8e3f0;text-align:left}th{background:#eaf0fb}
td:nth-last-child(-n+3){text-align:right;font-variant-numeric:tabular-nums}tfoot{font-weight:700}
button{background:#243281;color:white;border:0;border-radius:6px;padding:8px 12px;margin:8px 0 16px}
@media print{button{display:none}body{margin:0}}
</style><h1>Payroll Bill Book</h1>
<p>${escapeHtml([schoolName,run.month.slice(0,7),run.run_sequence&&'Run #'+run.run_sequence,run.status==='locked'?'Locked payroll':'Draft · for review'].filter(Boolean).join(' · '))}</p>
<button type="button" onclick="window.print()">Print / Save PDF</button>
<table><thead><tr><th>Code</th><th>Employee</th><th>Currency</th><th>Paid days</th><th>Gross</th><th>Deductions</th><th>Net payable</th></tr></thead>
<tbody>${rows.map(row=>`<tr>${cells(row)}</tr>`).join('')}</tbody>
<tfoot>${[...totals].map(([currency,values])=>`<tr><th colspan="4">Total · ${escapeHtml(currency)}</th>${cells(values.map(format))}</tr>`).join('')}</tfoot></table></html>`;
}

export function openPayrollBillBook(data){
  const url=URL.createObjectURL(new Blob([payrollBillBookHtml(data)],{type:'text/html'}));
  const link=document.createElement('a');
  link.href=url;
  link.target='_blank';
  link.rel='noopener noreferrer';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
