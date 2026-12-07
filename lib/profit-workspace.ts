import type {CostItem,ProfitInput} from './profit-calculator';
export type Scenario='conservative'|'expected'|'optimistic';
export const scenarios:Scenario[]=['conservative','expected','optimistic'];
export type BudgetItem={id:string;name:string;amount:string;quantity:string;unit:CostItem['unit'];useHoldingPeriod:boolean};
export type HorsePlan={id:string;name:string;included:boolean;sourceRecordId:string;saleId:string;purchasePrice:string;expectedPrice:string;conservativePrice:string;optimisticPrice:string;holdingMonths:string;commissionPercent:string;consignmentFee:string;birthYear:string;sex:string;sire:string;discipline:string;saleYear:string;loanPrincipal:string;loanApr:string;loanMonths:string;insuranceMonthly:string;contingencyPercent:string;targetReturn:string;items:BudgetItem[]};
export function newHorsePlan(id='horse-1'):HorsePlan{
 return {id,name:'Untitled horse',included:true,sourceRecordId:'',saleId:'',purchasePrice:'',expectedPrice:'',conservativePrice:'',optimisticPrice:'',holdingMonths:'12',commissionPercent:'',consignmentFee:'',birthYear:'',sex:'',sire:'',discipline:'',saleYear:'',loanPrincipal:'',loanApr:'',loanMonths:'12',insuranceMonthly:'',contingencyPercent:'',targetReturn:'20',items:[['board','Boarding','month'],['feed','Feed','month'],['training','Training','month'],['farrier','Farrier','visit'],['vet','Veterinary','item'],['transport','Transport','item']].map(([id,name,unit])=>({id,name,amount:'',quantity:unit==='month'?'12':unit==='visit'?'':'1',unit:unit as CostItem['unit'],useHoldingPeriod:unit==='month'}))};
}
export function planInputs(plan:HorsePlan){
 const errors:string[]=[];
 function number(value:string,label:string,required=false){
  if(required&&!value.trim()){errors.push(`${label} is required.`);return 0}
  const n=value.trim()?Number(value):0;
  if(!Number.isFinite(n)||n<0){errors.push(`${label} must be a nonnegative number.`);return 0}
  return n;
 }
 const purchasePrice=number(plan.purchasePrice,'Purchase price',true),expectedPrice=number(plan.expectedPrice,'Expected sale price',true),months=number(plan.holdingMonths,'Holding months',true);
 const consignmentFee=number(plan.consignmentFee,'Consignment / entry fee',true),commissionPercent=number(plan.commissionPercent,'Commission percentage',true);
 if(commissionPercent>=100)errors.push('Commission must be below 100%.');
 const items:CostItem[]=plan.items.map(item=>{
  const amount=number(item.amount,item.name||'Expense');
  return {id:item.id,name:item.name.trim()||'Other expense',amount,quantity:number(item.unit==='month'&&item.useHoldingPeriod?plan.holdingMonths:item.quantity,`${item.name} quantity`,amount>0),unit:item.unit};
 });
 const principal=number(plan.loanPrincipal,'Loan principal'),apr=number(plan.loanApr,'Loan APR',principal>0),loanMonths=number(plan.loanMonths,'Loan months',principal>0);
 if(principal>purchasePrice)errors.push('Purchase-loan principal cannot exceed the purchase price.');
 const interest=principal*apr/100*loanMonths/12;
 const insurance=number(plan.insuranceMonthly,'Monthly insurance');
 const reserve=items.reduce((sum,i)=>sum+i.amount*i.quantity,0)*number(plan.contingencyPercent,'Contingency percentage')/100;
 if(insurance>0)items.push({id:'advanced-insurance',name:'Insurance',amount:insurance,quantity:months,unit:'month'});
 if(interest>0)items.push({id:'advanced-interest',name:'Simple loan interest',amount:interest,quantity:1,unit:'item'});
 if(reserve>0)items.push({id:'advanced-reserve',name:'Contingency allowance',amount:reserve,quantity:1,unit:'item'});
 const prices={conservative:plan.conservativePrice.trim()?number(plan.conservativePrice,'Conservative price'):expectedPrice*.8,expected:expectedPrice,optimistic:plan.optimisticPrice.trim()?number(plan.optimisticPrice,'Optimistic price'):expectedPrice*1.2};
 const targetReturn=number(plan.targetReturn,'Target return');
 if(![...Object.values(prices),interest,reserve,...items.map(i=>i.amount*i.quantity),purchasePrice+consignmentFee+items.reduce((n,i)=>n+i.amount*i.quantity,0)].every(Number.isFinite))errors.push('One or more amounts are too large to calculate.');
 const inputs:Record<Scenario,ProfitInput>=Object.fromEntries(scenarios.map(s=>[s,{purchasePrice,items,consignmentFee,commissionRate:commissionPercent/100,salePrice:prices[s]}])) as Record<Scenario,ProfitInput>;
 return {errors,inputs,prices,targetReturn,months,interest,reserve};
}
/** Restore known fields only, with bounded lists; ignore stale or malformed saves. */
export function restorePlans(raw:unknown):HorsePlan[]|null{
 if(!Array.isArray(raw)||!raw.length||raw.length>50)return null;
 const plans=raw.map((value,index)=>{
  if(!value||typeof value!=='object')return null;
  const base=newHorsePlan(`horse-${index+1}`),r=value as Record<string,unknown>;
  for(const key of Object.keys(base) as (keyof HorsePlan)[]){
   if(typeof base[key]==='string'&&typeof r[key]==='string')(base as unknown as Record<string,unknown>)[key]=(r[key] as string).slice(0,500);
  }
  base.included=r.included!==false;
  if(Array.isArray(r.items))base.items=r.items.slice(0,100).flatMap((v,index)=>{
   if(!v||typeof v!=='object')return [];
   const i=v as Record<string,unknown>;
   return [{id:typeof i.id==='string'?i.id:`cost-${index}`,name:typeof i.name==='string'?i.name.slice(0,120):'Other expense',amount:typeof i.amount==='string'?i.amount:'',quantity:typeof i.quantity==='string'?i.quantity:'1',unit:['month','visit','item'].includes(String(i.unit))?i.unit as CostItem['unit']:'item' as const,useHoldingPeriod:i.useHoldingPeriod===true}];
  });
  return base;
 });
 if(plans.some(p=>p===null))return null;
 const valid=plans as HorsePlan[];
 if(new Set(valid.map(p=>p.id)).size!==valid.length)return null;
 return valid;
}
