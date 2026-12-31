const securityHeaders={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{...securityHeaders,'content-type':'application/json; charset=utf-8'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str=(v,max)=>typeof v==='string'&&v.trim().length>=2&&v.trim().length<=max?v.trim():null;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
function config(env){
 return env.FITFLOW_ENV==='hml'&&env.OUTBOUND_ENABLED==='false'&&!!env.DB&&
 /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER||'')&&
 /^[a-f0-9]{64}$/i.test(env.ACCESS_AUD||'')&&!!env.HML_ALLOWED_EMAILS;
}
// Validate signed application token, not the unsigned email header. Only explicitly admitted pilot emails.
export async function authenticate(req,env,fetcher=fetch){
 try{
  const t=req.headers.get('cf-access-jwt-assertion');
  if(!t||t.length>8192)return null;
  const parts=t.split('.');if(parts.length!==3)return null;
  const [h,p,s]=parts,head=JSON.parse(new TextDecoder().decode(bytes(h))),claims=JSON.parse(new TextDecoder().decode(bytes(p)));
  const now=Math.floor(Date.now()/1000);
  if(head.alg!=='RS256'||typeof head.kid!=='string'||claims.iss!==env.ACCESS_ISSUER||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||claims.type!=='app'||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.nbf)||claims.nbf>now||typeof claims.sub!=='string'||!claims.sub||typeof claims.email!=='string')return null;
  const email=claims.email.toLowerCase();
  if(!env.HML_ALLOWED_EMAILS.split(',').map(x=>x.trim().toLowerCase()).includes(email))return null;
  const r=await fetcher(env.ACCESS_ISSUER+'/cdn-cgi/access/certs',{redirect:'error'});
  if(!r.ok)return null;
  const {keys}=await r.json(),key=keys.find(k=>k.kid===head.kid&&k.kty==='RSA');
  if(!key)return null;
  const pub=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pub,bytes(s),new TextEncoder().encode(h+'.'+p)))return null;
  return {subject:claims.sub,email};
 }catch{return null}
}
async function body(req){
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw Error('invalid');
 const b=await req.arrayBuffer();if(b.byteLength>8192)throw Error('invalid');
 const o=JSON.parse(new TextDecoder().decode(b));
 if(!o||typeof o!=='object'||Array.isArray(o))throw Error('invalid');return o;
}
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
const list=async(db,sql,...args)=>(await query(db,sql,...args).all()).results;
// Tenant authorization always derives from verified identity. Never trust role or tenant from payload.
export async function workspaceRole(db,tenant,subject){
 const row=await query(db,`SELECT CASE WHEN w.owner_subject=? THEN 'owner' ELSE m.role END AS role
 FROM ff_workspaces w LEFT JOIN ff_memberships m ON m.tenant_id=w.id AND m.user_subject=?
 WHERE w.id=? AND (w.owner_subject=? OR m.user_subject=?)`,subject,subject,tenant,subject,subject).first();
 return row?.role??null;
}
export async function handle(req,env,fetcher=fetch){
 const u=new URL(req.url),p=u.pathname,method=req.method;
 if(p==='/api/health'&&method==='GET')return json(200,{environment:'hml',configured:config(env),outbound:false});
 if(!config(env))return json(503,{error:'Homologação não configurada.'});
 const who=await authenticate(req,env,fetcher);if(!who)return json(401,{error:'Acesso restrito ao piloto.'});
 if(!p.startsWith('/api/')){
  if(!['GET','HEAD'].includes(method))return json(405,{error:'Método não permitido'});
  const a=await env.ASSETS.fetch(req),h=new Headers(a.headers);
  for(const [k,v] of Object.entries(securityHeaders))h.set(k,v);
  h.set('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  return new Response(a.body,{status:a.status,headers:h});
 }
 if(!['GET','POST'].includes(method))return json(405,{error:'Método não permitido'});
 if(method==='POST'&&req.headers.get('origin')!==u.origin)return json(403,{error:'Origem inválida'});
 const db=env.DB,subject=who.subject;
 try{
  if(p==='/api/me'&&method==='GET')return json(200,{email:who.email});
  if(p==='/api/workspaces'&&method==='GET')return json(200,await list(db,`SELECT DISTINCT w.id,w.name,w.brand_color,
   CASE WHEN w.owner_subject=? THEN 'owner' ELSE m.role END AS role FROM ff_workspaces w
   LEFT JOIN ff_memberships m ON m.tenant_id=w.id AND m.user_subject=? WHERE w.owner_subject=? OR m.user_subject=? LIMIT 50`,subject,subject,subject,subject));
  if(p==='/api/workspaces'&&method==='POST'){
   const b=await body(req),name=str(b.name,80),color=b.brand_color??'#F97316';
   if(!name||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))return json(400,{error:'Nome ou cor inválida'});
   const id=crypto.randomUUID();await query(db,'INSERT INTO ff_workspaces(id,owner_subject,name,brand_color) VALUES(?,?,?,?)',id,subject,name,color).run();
   return json(201,{id,name,brand_color:color,role:'owner'});
  }
  const m=p.match(/^\/api\/workspaces\/([^/]+)\/(students|cycles|jobs)$/);
  if(!m||!uuid.test(m[1]))return json(404,{error:'Não encontrado.'});
  const [,tenant,resource]=m,role=await workspaceRole(db,tenant,subject);
  if(!role)return json(404,{error:'Não encontrado.'});
  if(method==='GET'){
   const sql={students:'SELECT id,name,email,whatsapp,status,created_at FROM ff_students WHERE tenant_id=? ORDER BY created_at DESC LIMIT 100',
    cycles:'SELECT id,student_id,delivered_on FROM ff_cycles WHERE tenant_id=? ORDER BY delivered_on DESC LIMIT 100',
    jobs:'SELECT id,cycle_id,kind,due_on,status FROM ff_jobs WHERE tenant_id=? ORDER BY due_on LIMIT 100'};
   return json(200,await list(db,sql[resource],tenant));
  }
  if(!['owner','coach'].includes(role))return json(403,{error:'Somente leitura.'});
  if(resource==='students'){
   const b=await body(req),name=str(b.name,100),email=b.email||null,whatsapp=b.whatsapp||null;
   if(!name||(email!==null&&(typeof email!=='string'||email.length>254||!email.includes('@')))||(whatsapp!==null&&(typeof whatsapp!=='string'||!/^\d{10,15}$/.test(whatsapp))))return json(400,{error:'Dados inválidos.'});
   const id=crypto.randomUUID();
   const r=await query(db,`INSERT INTO ff_students(id,tenant_id,name,email,whatsapp)
     SELECT ?,w.id,?,?,? FROM ff_workspaces w WHERE w.id=? AND (w.owner_subject=? OR EXISTS(SELECT 1 FROM ff_memberships m WHERE m.tenant_id=w.id AND m.user_subject=? AND m.role='coach'))`,id,name,email,whatsapp,tenant,subject,subject).run();
   if(r.meta.changes!==1)return json(403,{error:'Sem permissão.'});
   return json(201,{id,name});
  }
  if(resource==='cycles'){
   const b=await body(req);if(typeof b.student_id!=='string'||!uuid.test(b.student_id)||!date(b.delivered_on))return json(400,{error:'Aluno ou data inválida.'});
   const id=crypto.randomUUID();
   const r=await query(db,`INSERT INTO ff_cycles(id,tenant_id,student_id,delivered_on)
    SELECT ?,s.tenant_id,s.id,? FROM ff_students s JOIN ff_workspaces w ON w.id=s.tenant_id
    WHERE s.tenant_id=? AND s.id=? AND (w.owner_subject=? OR EXISTS(SELECT 1 FROM ff_memberships m WHERE m.tenant_id=w.id AND m.user_subject=? AND m.role='coach'))`,id,b.delivered_on,tenant,b.student_id,subject,subject).run();
   if(r.meta.changes!==1)return json(404,{error:'Aluno não encontrado.'});
   return json(201,{id,status:'draft'});
  }
  return json(405,{error:'Disparos desativados na homologação.'});
 }catch{return json(400,{error:'Operação não concluída.'});}
}
export default {fetch:(req,env)=>handle(req,env)};
