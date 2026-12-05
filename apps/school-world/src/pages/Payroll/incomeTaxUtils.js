import { appLocale } from "../../school-locale.js";
export const INCOME_TAX_CALCULATION_KEYS=Object.freeze(['standard_deduction','income_tax_enabled','cess_percent','rebate_threshold','rebate_max']);

export function parseIncomeAmount(value){
 const raw=String(value??'').replace(/,/g,'').trim();
 if(raw==='' )return null;
 if(!/^\d{1,12}(?:\.\d{0,2})?$/.test(raw))return null;
 return raw;
}

export function formatIncomeAmount(value){
 const raw=parseIncomeAmount(value);
 if(raw===null)return String(value??'').replace(/[^\d.]/g,'');
 const [whole,decimal]=raw.split('.');
 const grouped=Number(whole).toLocaleString(appLocale(),{maximumFractionDigits:0,useGrouping:true});
 const meaningfulDecimal=decimal?.replace(/0+$/,'');
 return meaningfulDecimal?grouped+'.'+meaningfulDecimal:grouped;
}

export function formatPolicyNumericValue(value,grouped=false){
 const raw=String(value??'').replace(/,/g,'').trim();
 if(!/^\d{1,12}(?:\.\d{1,4})?$/.test(raw))return raw;
 const [whole,fraction]=raw.split('.'),trimmed=fraction?.replace(/0+$/,'');
 const formatted=grouped?Number(whole).toLocaleString(appLocale(),{maximumFractionDigits:0,useGrouping:true}):whole;
 return trimmed?formatted+'.'+trimmed:formatted;
}

export function appendPayrollSlab(policy,taxType){
 const rows=policy.slabs.filter(row=>row.tax_type===taxType),last=rows.at(-1);
 if(taxType==='income'&&last&&(last.upper_amount==null||last.upper_amount===''))return policy;
 const row={tax_type:taxType,lower_amount:last?taxType==='income'?nextIncomeSlabStart(last.upper_amount):last.upper_amount??'':'0',upper_amount:null,rate:taxType==='income'?'':null,fixed_amount:taxType==='pt'?'':null};
 return {...policy,slabs:[...policy.slabs,row]};
}

export function normalizeIncomeSlabs(slabs){
 let previousIncome=null;
 return slabs.map(slab=>{
  if(slab.tax_type!=='income')return slab;
  const upper=slab.upper_amount===''||slab.upper_amount==null?null:parseIncomeAmount(slab.upper_amount);
  let lower=parseIncomeAmount(slab.lower_amount);
  if(previousIncome?.upper_amount!=null&&lower===previousIncome.upper_amount)lower=nextIncomeSlabStart(previousIncome.upper_amount);
  const parsedRate=slab.rate===''||slab.rate==null?null:Number(slab.rate);
  const normalized={...slab,lower_amount:lower,upper_amount:upper,rate:parsedRate==null||!Number.isFinite(parsedRate)?null:String(parsedRate)};
  previousIncome=normalized;
  return normalized;
 });
}

export function nextIncomeSlabStart(lastUpper){
 const normalized=parseIncomeAmount(lastUpper);
 if(normalized===null)return '0';
 const [whole,decimal='']=normalized.split('.'),paise=BigInt(whole)*100n+BigInt(decimal.padEnd(2,'0'))+100n;
 const amount=String(paise/100n),fraction=String(paise%100n).padStart(2,'0');
 return fraction==='00'?amount:amount+'.'+fraction;
}

export function incomeSlabsAreContiguous(slabs){
 const rows=[...slabs].filter(slab=>slab.tax_type==='income').sort((a,b)=>Number(a.lower_amount)-Number(b.lower_amount));
 const paise=value=>{const normalized=parseIncomeAmount(value);if(normalized===null)return null;const [whole,decimal='']=normalized.split('.');return BigInt(whole)*100n+BigInt(decimal.padEnd(2,'0'));};
 return rows.every((row,index)=>index===0||rows[index-1].upper_amount!=null&&[0n,100n].includes(paise(row.lower_amount)-paise(rows[index-1].upper_amount)));
}

export function buildIncomeTaxRevision(base,draft,part,academicYearId){
 if(!['slabs','calculation'].includes(part))throw new Error('Unsupported Income Tax save section.');
 const next={...base,title:draft.title??base.title,effective_from:draft.effective_from??base.effective_from,currency:draft.currency??base.currency,academic_year_id:academicYearId,values:{...base.values},slabs:[...base.slabs]};
 if(part==='slabs')next.slabs=[...next.slabs.filter(slab=>slab.tax_type!=='income'),...normalizeIncomeSlabs(draft.slabs.filter(slab=>slab.tax_type==='income'))];
 else for(const key of INCOME_TAX_CALCULATION_KEYS)next.values[key]=draft.values[key]??null;
 next.values=Object.fromEntries(Object.entries(next.values).filter(([,value])=>value!==null&&value!==''));
 return next;
}
