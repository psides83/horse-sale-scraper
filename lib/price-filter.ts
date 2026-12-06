export function matchesAmount(amount:number|null, min:string, max:string, lowerComparison='gte', upperComparison='lte'){
 const lower=min.trim(),upper=max.trim();
 if(!lower&&!upper)return true;
 if(amount===null||!Number.isFinite(amount))return false;
 if(lower){const n=Number(lower);if(!Number.isFinite(n)||n<0||(lowerComparison==='gt'?amount<=n:amount<n))return false;}
 if(upper){const n=Number(upper);if(!Number.isFinite(n)||n<0||(upperComparison==='lt'?amount>=n:amount>n))return false;}
 return true;
}
