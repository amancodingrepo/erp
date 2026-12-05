import React from 'react';
import { appLocale } from "../../school-locale.js";

export default function PayrollLossOfPay({entry}){
 if(entry.gross_before_lop==null||entry.loss_of_pay==null)return null;
 const {currency,gross_before_lop:before,loss_of_pay:loss}=entry;
 const after=entry.salary_gross??Number(before)-Number(loss);
 const format=value=>new Intl.NumberFormat(appLocale(),{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
 return <dl className="pr-lop-breakdown" aria-label="Loss of Pay breakdown">
  <div><dt>Salary before LOP</dt><dd>{format(before)}</dd></div>
  <div><dt>Loss of Pay (LOP)</dt><dd className="pr-payroll-deduction">−{format(loss)}</dd></div>
  <div><dt>Salary after LOP</dt><dd>{format(after)}</dd></div>
 </dl>;
}
