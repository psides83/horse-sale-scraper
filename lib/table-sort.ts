export type SortValue = string | number | null | undefined;
export function sortRows<T>(rows:T[],sort:string,columns:Record<string,(row:T)=>SortValue>):T[]{
 const [column,direction]=sort.split(':');
 const accessor=columns[column] || Object.values(columns)[0];
 if(!accessor)return [...rows];
 const multiplier=direction==='desc'?-1:1;
 return rows.map((row,index)=>({row,index})).sort((a,b)=>{
  const av=accessor(a.row),bv=accessor(b.row);
  const missing=(v:SortValue)=>v===null||v===undefined||typeof v==='number'&&!Number.isFinite(v);
  if(missing(av)||missing(bv))return missing(av)&&missing(bv)?a.index-b.index:missing(av)?1:-1;
  const result=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:'base'});
  return result*multiplier||a.index-b.index;
 }).map(({row})=>row);
}
