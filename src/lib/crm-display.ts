export type DealMoney={amount?:number|null;setup_amount?:number|null;mrr_amount?:number|null};
// Only the first month's recurring revenue is included; never imply a contract total.
export function initialRevenue(d:DealMoney):number|null {
 if(d.setup_amount==null&&d.mrr_amount==null)return d.amount??null;
 return (d.setup_amount??0)+(d.mrr_amount??0);
}
function sumKnown(values:(number|null|undefined)[]):number|null {
 const known=values.filter((v):v is number=>v!=null&&Number.isFinite(v));
 return known.length?known.reduce((a,b)=>a+b,0):values.length?null:0;
}
export function moneyTotals(rows:DealMoney[]){return{
 setup:sumKnown(rows.map(d=>d.setup_amount)),mrr:sumKnown(rows.map(d=>d.mrr_amount)),
 initial:sumKnown(rows.map(initialRevenue)),
 incomplete:rows.filter(d=>d.setup_amount==null||d.mrr_amount==null).length,
};}
