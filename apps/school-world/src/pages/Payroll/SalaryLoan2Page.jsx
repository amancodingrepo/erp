import React from 'react';
import SalaryLoan2App from './salaryLoan2/SalaryLoan2App.tsx';
import './salaryLoan2Frame.css';

export default function SalaryLoan2Page({canView=false,meta,can,refresh=0}){
 if(!canView)return <p role="alert">Your role does not allow this page.</p>;
 if(!meta)return <p role="status">Loading salary loans…</p>;
 return <section className="mh-page-salary-loan-2" aria-label="Salary Loan 2">
  <SalaryLoan2App meta={meta} can={can} refresh={refresh}/>
 </section>;
}
