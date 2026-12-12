import type {Book} from './types';

// A missing unit price is not a zero-price physical copy.
export function bookValuation(book:Pick<Book,'price'|'copies'>):number|null {
  if(book.copies.length===0)return 0;
  return book.price==null||!Number.isFinite(book.price)?null:book.price*book.copies.length;
}
export function totalBookValuation(books:Array<Pick<Book,'price'|'copies'>>):number|null {
  let total=0;
  for(const book of books){const value=bookValuation(book);if(value==null)return null;total+=value;}
  return total;
}
export function catalogMetadataValues(data:Partial<Book>){
  return {title:data.title||'',author:data.author||'',publisher:data.publisher||'',
    year:data.publishYear==null?'':String(data.publishYear),pages:data.pages==null?'':String(data.pages),
    price:data.price==null?'':String(data.price),language:data.language||'',category:data.category||'',
    description:data.description||'',callNumber:data.callNumber||'',edition:data.edition||''};
}

export function monthlyLibraryActivity(loans:Array<{issueDate:string;returnDate?:string;dueDate:string;status:string}>,today:string){
  const [year,month]=today.split('-').map(Number);
  return Array.from({length:5},(_,index)=>{
    const date=new Date(Date.UTC(year,month-1-4+index,1));
    const key=date.toISOString().slice(0,7);
    return{month:date.toLocaleDateString('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'}),
      issued:loans.filter(l=>l.issueDate.startsWith(key)).length,
      returned:loans.filter(l=>l.returnDate?.startsWith(key)).length,
      overdue:loans.filter(l=>['Issued','Overdue'].includes(l.status)&&l.dueDate<today&&l.dueDate.startsWith(key)).length};
  });
}
