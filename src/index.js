import {validateState} from "./validate.js";
const MAX=500000, enc=new TextEncoder(),dec=new TextDecoder();
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
let keyCache={issuer:"",until:0,keys:[]};
async function keys(issuer,refresh=false){
 if(!refresh&&keyCache.issuer===issuer&&keyCache.until>Date.now())return keyCache.keys;
 const r=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"error"});if(!r.ok)throw Error("keys");const j=await r.json();
 if(!Array.isArray(j.keys))throw Error("keys");keyCache={issuer,until:Date.now()+300000,keys:j.keys};return j.keys;
}
async function identity(request,env){
 const issuer=String(env.ACCESS_TEAM_DOMAIN||"").replace(/\/$/,"");
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||typeof env.ACCESS_AUD!=="string"||!env.ACCESS_AUD)return null;
 const token=request.headers.get("Cf-Access-Jwt-Assertion");if(!token||token.length>16000)return null;
 try{
 const [h,p,s,...extra]=token.split(".");if(extra.length||!s)return null;
 const header=JSON.parse(dec.decode(b64(h))),claims=JSON.parse(dec.decode(b64(p)));
 if(header.alg!=="RS256"||typeof header.kid!=="string"||claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||(claims.nbf!=null&&(!Number.isFinite(claims.nbf)||claims.nbf>Date.now()/1000+30))||typeof claims.sub!=="string"||!claims.sub||typeof claims.email!=="string"||!claims.email.includes("@"))return null;
 let jwk=(await keys(issuer)).find(k=>k.kid===header.kid&&k.kty==="RSA");if(!jwk)jwk=(await keys(issuer,true)).find(k=>k.kid===header.kid&&k.kty==="RSA");if(!jwk)return null;
 const k=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",k,b64(s),enc.encode(h+"."+p)))return null;
 const digest=await crypto.subtle.digest("SHA-256",enc.encode(issuer+"|"+claims.sub));
 return {id:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""),email:claims.email};
 }catch{return null}
}
async function readBody(req){
 if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("content");
 const r=req.body?.getReader();if(!r)throw Error("body");const parts=[];let n=0;
 while(true){const a=await r.read();if(a.done)break;n+=a.value.byteLength;if(n>MAX+4096){await r.cancel();throw Error("size")}parts.push(a.value)}
 const out=new Uint8Array(n);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.byteLength}return JSON.parse(dec.decode(out));
}
export default {async fetch(request,env){
 const url=new URL(request.url),p=url.pathname,m=request.method;
 if(!p.startsWith("/api/")){
 const res=await env.ASSETS.fetch(request);const h=new Headers(res.headers);
 h.set("X-Content-Type-Options","nosniff");h.set("Referrer-Policy","no-referrer");h.set("X-Frame-Options","DENY");
 h.set("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' https://cdn.jsdelivr.net https://tessdata.projectnaptha.com; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");h.set("Cache-Control","no-store");
 return new Response(res.body,{status:res.status,headers:h});
 }
 const user=await identity(request,env);if(!user)return json({error:"access_required"},401);
 const db=env.DB;
 try{
 if(p==="/api/health"&&m==="GET"){await db.prepare("SELECT revision FROM apex_private_state LIMIT 1").first();return json({status:"ok",database:"connected",mode:"private"})}
 if(p==="/api/me"&&m==="GET")return json({user});
 if(p==="/api/state"&&m==="GET"){
 const row=await db.prepare("SELECT revision,payload,updated_at FROM apex_private_state WHERE owner=?").bind(user.id).first();
 return json(row?{owner:user.id,revision:row.revision,state:JSON.parse(row.payload),updatedAt:row.updated_at}:{owner:user.id,revision:0,state:null});
 }
 if(p==="/api/history"&&m==="GET"){
 const rev=url.searchParams.get("revision");
 if(rev!==null){if(!/^\d{1,12}$/.test(rev))return json({error:"invalid_revision"},400);const row=await db.prepare("SELECT revision,payload,updated_at FROM apex_private_history WHERE owner=? AND revision=?").bind(user.id,Number(rev)).first();return row?json({owner:user.id,revision:row.revision,state:JSON.parse(row.payload),updatedAt:row.updated_at}):json({error:"not_found"},404)}
 const r=await db.prepare("SELECT revision,updated_at,archived_at FROM apex_private_history WHERE owner=? ORDER BY revision DESC LIMIT 10").bind(user.id).all();return json({owner:user.id,history:r.results});
 }
 if((p==="/api/state"&&m==="PUT")||(p==="/api/validate"&&m==="POST")){
 if(request.headers.get("Origin")!==url.origin)return json({error:"origin"},403);
 let input;try{input=await readBody(request)}catch{return json({error:"invalid_body"},400)}
 if(input?.owner!==user.id)return json({error:'identity_changed'},403);const payload=JSON.stringify(input?.state);if(!payload||enc.encode(payload).length>MAX||!validateState(input.state))return json({error:"invalid_state"},400);
 if(p==="/api/validate")return json({valid:true});
 const rev=input.revision,op=input.operationId;
 if(!Number.isSafeInteger(rev)||rev<0||rev>1e12||typeof op!=="string"||!/^[a-f0-9-]{36}$/.test(op))return json({error:"invalid_revision"},400);
 const previous=await db.prepare("SELECT revision,operation_id FROM apex_private_state WHERE owner=?").bind(user.id).first();
 if(previous?.operation_id===op&&previous.revision===rev+1)return json({revision:previous.revision});
 let result;
 if(rev===0)result=await db.prepare("INSERT OR IGNORE INTO apex_private_state(owner,revision,payload,operation_id) VALUES(?,1,?,?)").bind(user.id,payload,op).run();
 else result=await db.prepare("UPDATE apex_private_state SET revision=revision+1,payload=?,operation_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE owner=? AND revision=?").bind(payload,op,user.id,rev).run();
 if(result.meta.changes===1)return json({revision:rev+1});
 const latest=await db.prepare("SELECT revision,operation_id FROM apex_private_state WHERE owner=?").bind(user.id).first();
 if(latest?.operation_id===op&&latest.revision===rev+1)return json({revision:latest.revision});
 return json({error:"conflict",revision:latest?.revision||0},409);
 }
 return json({error:"not_found"},404);
 }catch{return json({error:"service_unavailable"},503)}
}};
