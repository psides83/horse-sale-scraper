/** Cash projections, not tax or accounting income. Amounts are USD. */
export type CostItem={id:string;name:string;amount:number;quantity:number;unit:'month'|'visit'|'item'};
export type ProfitInput={purchasePrice:number;items:CostItem[];consignmentFee:number;commissionRate:number;salePrice:number};
const finiteNonnegative=(n:number)=>Number.isFinite(n)&&n>=0;
export function profitProjection(input:ProfitInput){
 if(![input.purchasePrice,input.consignmentFee,input.salePrice].every(finiteNonnegative)||!finiteNonnegative(input.commissionRate)||input.commissionRate>=1||input.items.some(i=>!finiteNonnegative(i.amount)||!finiteNonnegative(i.quantity)))return null;
 const itemized=input.items.map(item=>({...item,total:item.amount*item.quantity}));
 const operatingCosts=itemized.reduce((sum,item)=>sum+item.total,0);
 const invested=input.purchasePrice+operatingCosts+input.consignmentFee;
 const commission=input.salePrice*input.commissionRate;
 if(![operatingCosts,invested,commission,invested+commission].every(Number.isFinite))return null;
 const proceeds=input.salePrice-commission-input.consignmentFee;
 const profit=input.salePrice-commission-invested;
 const breakEven=invested/(1-input.commissionRate);
 return {itemized,operatingCosts,invested,commission,proceeds,profit,breakEven,roi:invested>0?profit/invested*100:null,
  totalCosts:invested+commission,profitMargin:input.salePrice>0?profit/input.salePrice*100:null};
}
export function salePriceForReturn(invested:number,commissionRate:number,targetReturnPercent:number){
 if(!finiteNonnegative(invested)||!finiteNonnegative(commissionRate)||commissionRate>=1||!finiteNonnegative(targetReturnPercent))return null;
 const price=invested*(1+targetReturnPercent/100)/(1-commissionRate);
 return Number.isFinite(price)?price:null;
}
export function maximumPurchasePrice(salePrice:number,operatingAndFlatFees:number,commissionRate:number,targetReturnPercent:number){
 if(![salePrice,operatingAndFlatFees,commissionRate,targetReturnPercent].every(finiteNonnegative)||commissionRate>=1)return null;
 // A negative result means the target is impossible even with a free horse.
 const price=salePrice*(1-commissionRate)/(1+targetReturnPercent/100)-operatingAndFlatFees;
 return Number.isFinite(price)?price:null;
}
