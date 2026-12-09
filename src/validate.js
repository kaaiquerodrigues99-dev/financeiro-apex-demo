export function validateState(s){
 const obj=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
 const int=(n,min=-100000000000,max=100000000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const str=(v,n=160)=>typeof v==="string"&&v.length<=n&&!/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
 const id=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v)&&!["__proto__","constructor","prototype"].includes(v);
 const month=v=>typeof v==="string"&&/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(v);
 const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&month(v.slice(0,7))&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const arr=(v,n,f)=>Array.isArray(v)&&v.length<=n&&v.every(f);
 const uniq=(v,f)=>new Set(v.map(f)).size===v.length;
 let nodes=0;function safe(v,d=0){if(++nodes>150000||d>12)return false;if(v===null||typeof v==="boolean")return true;if(typeof v==="number")return Number.isFinite(v)&&Math.abs(v)<=1e12;if(typeof v==="string")return str(v,4000);if(Array.isArray(v))return v.length<=10000&&v.every(x=>safe(x,d+1));return obj(v)&&Object.keys(v).length<=1000&&Object.entries(v).every(([k,x])=>!["__proto__","constructor","prototype"].includes(k)&&str(k,160)&&safe(x,d+1))}
 if(!obj(s)||s.demo===true||!safe(s)||!obj(s.plans)||!obj(s.pro)||!["dark","light","mid"].includes(s.theme)||!int(s.opening)||!month(s.openingMonth))return false;
 const cats=["Moradia","Alimentação","Transporte","Saúde","Lazer","Assinaturas","Educação","Outros","Salário","Renda extra","Reembolso"];
 if(!arr(s.transactions,10000,t=>obj(t)&&id(t.id)&&str(t.description,150)&&t.description.trim().length>0&&["expense","income"].includes(t.type)&&int(t.cents,1)&&cats.includes(t.category)&&["paid","pending"].includes(t.status)&&month(t.reference)&&date(t.due)&&(t.paidDate==null||date(t.paidDate))&&(t.status!=="paid"||date(t.paidDate))&&str(t.account,80)&&(!t.card||str(t.card,80))&&(!t.group||id(t.group))&&(!t.series||["recurring","installment"].includes(t.series))&&(!t.nature||["fixed","variable"].includes(t.nature))&&(!t.purchaseDate||date(t.purchaseDate)))||!uniq(s.transactions,t=>t.id))return false;
 if(!Object.entries(s.plans).every(([k,v])=>month(k)&&obj(v)&&int(v.budget,0)&&int(v.reserve,0)))return false;
 const p=s.pro;
 return arr(p.accounts,200,a=>obj(a)&&str(a.name,60)&&a.name.trim()&&int(a.opening)&&(a.reconciled==null||int(a.reconciled)))&&uniq(p.accounts,a=>a.name.toLowerCase())&&arr(p.cards,200,c=>obj(c)&&str(c.name,60)&&c.name.trim()&&int(c.limit,0)&&int(c.close,1,31)&&int(c.due,1,31))&&uniq(p.cards,c=>c.name.toLowerCase())&&arr(p.debts,500,d=>obj(d)&&str(d.name,60)&&d.name.trim()&&int(d.balance,0))&&arr(p.audit,300,a=>obj(a)&&str(a.when,50)&&str(a.action,160)&&str(a.detail,400))&&arr(p.order,30,x=>int(x,0,29))&&uniq(p.order,x=>x)&&arr(p.hidden,30,x=>int(x,0,29))&&arr(p.shortcuts,10,x=>["agenda","plan","reports","intel","transactions"].includes(x))&&int(p.salaryDay,0,31)&&arr(p.notified,30,x=>str(x,4000))&&arr(s.ideas,100,x=>int(x,0,100))&&str(s.idea||"",4000);
}
