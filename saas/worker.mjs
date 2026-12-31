import {businessDue} from './operations.mjs';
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
  const m=p.match(/^\/api\/workspaces\/([^/]+)\/(students|cycles|jobs|plans|contracts|deliveries|holidays|agenda|profile)(?:\/([^/]+))?$/);
  if(!m||!uuid.test(m[1]))return json(404,{error:'Não encontrado.'});
  const [,tenant,resource,record]=m,role=await workspaceRole(db,tenant,subject);
  if(!role)return json(404,{error:'Não encontrado.'});
  if(record&&!uuid.test(record))return json(404,{error:'Não encontrado.'});
  if(record&&!(resource==='profile'||resource==='deliveries'||resource==='students'))return json(404,{error:'Não encontrado.'});
  const writeAccess="(w.owner_subject=? OR EXISTS(SELECT 1 FROM ff_memberships m WHERE m.tenant_id=w.id AND m.user_subject=? AND m.role='coach'))";
  if(method==='GET'){
   if(resource==='profile'&&record){
    const student=await query(db,'SELECT id,name,email,whatsapp,status,created_at FROM ff_students WHERE tenant_id=? AND id=?',tenant,record).first();
    if(!student)return json(404,{error:'Aluno não encontrado.'});
    const [contracts,deliveries,cycles,jobs]=await Promise.all([
     list(db,'SELECT id,plan_name,price_cents,starts_on,expires_on,status FROM ff_contracts WHERE tenant_id=? AND student_id=? ORDER BY starts_on DESC LIMIT 100',tenant,record),
     list(db,'SELECT id,received_on,due_on,delivered_on,status FROM ff_deliveries WHERE tenant_id=? AND student_id=? ORDER BY due_on DESC LIMIT 100',tenant,record),
     list(db,'SELECT id,delivered_on FROM ff_cycles WHERE tenant_id=? AND student_id=? ORDER BY delivered_on DESC LIMIT 100',tenant,record),
     list(db,'SELECT j.kind,j.due_on,j.status FROM ff_jobs j JOIN ff_cycles c ON c.tenant_id=j.tenant_id AND c.id=j.cycle_id WHERE j.tenant_id=? AND c.student_id=? ORDER BY j.due_on LIMIT 100',tenant,record)
    ]);return json(200,{student,contracts,deliveries,cycles,jobs});
   }
   if(record||resource==='profile')return json(404,{error:'Não encontrado.'});
   if(resource==='agenda'){
    const from=u.searchParams.get('from'),to=u.searchParams.get('to');
    if(!date(from)||!date(to)||to<from||Date.parse(to)-Date.parse(from)>93*86400000)return json(400,{error:'Intervalo inválido (até 93 dias).'});
    const rows=await list(db,`SELECT * FROM (
     SELECT d.id,d.student_id,s.name AS student_name,'Entrega' AS kind,d.due_on AS day,d.status FROM ff_deliveries d JOIN ff_students s ON s.tenant_id=d.tenant_id AND s.id=d.student_id WHERE d.tenant_id=? AND d.status='pending'
     UNION ALL SELECT c.id,c.student_id,s.name,'Renovação',date(c.expires_on,'-7 days'),'draft' FROM ff_contracts c JOIN ff_students s ON s.tenant_id=c.tenant_id AND s.id=c.student_id WHERE c.tenant_id=? AND c.status='active' AND s.status='active'
     UNION ALL SELECT CAST(j.id AS TEXT),c.student_id,s.name,j.kind,j.due_on,j.status FROM ff_jobs j JOIN ff_cycles c ON c.tenant_id=j.tenant_id AND c.id=j.cycle_id JOIN ff_students s ON s.tenant_id=c.tenant_id AND s.id=c.student_id WHERE j.tenant_id=? AND j.status IN ('draft','pending') AND s.status='active'
    ) WHERE day BETWEEN ? AND ? ORDER BY day,id LIMIT 500`,tenant,tenant,tenant,from,to);
    return json(200,rows);
   }
   const sql={plans:'SELECT id,name,duration_days,price_cents FROM ff_plans WHERE tenant_id=? ORDER BY name LIMIT 100',
    contracts:'SELECT id,student_id,plan_id,plan_name,price_cents,starts_on,expires_on,status FROM ff_contracts WHERE tenant_id=? ORDER BY expires_on DESC LIMIT 100',
    deliveries:'SELECT id,student_id,received_on,due_on,delivered_on,status FROM ff_deliveries WHERE tenant_id=? ORDER BY due_on DESC LIMIT 100',
    holidays:'SELECT day,name FROM ff_holidays WHERE tenant_id=? ORDER BY day LIMIT 100',
    students:'SELECT id,name,email,whatsapp,status,created_at FROM ff_students WHERE tenant_id=? ORDER BY created_at DESC LIMIT 100',
    cycles:'SELECT id,student_id,delivered_on FROM ff_cycles WHERE tenant_id=? ORDER BY delivered_on DESC LIMIT 100',
    jobs:'SELECT id,cycle_id,kind,due_on,status FROM ff_jobs WHERE tenant_id=? ORDER BY due_on LIMIT 100'};
   if(!sql[resource])return json(404,{error:'Não encontrado.'});
   return json(200,await list(db,sql[resource],tenant));
  }
  if(!['owner','coach'].includes(role))return json(403,{error:'Somente leitura.'});
  if(resource==='plans'&&!record){
   const b=await body(req),name=str(b.name,80),duration=b.duration_days,price=b.price_cents;
   if(!name||!Number.isInteger(duration)||duration<1||duration>730||!Number.isInteger(price)||price<0||price>100000000)return json(400,{error:'Plano inválido.'});
   const id=crypto.randomUUID(),r=await query(db,`INSERT INTO ff_plans(id,tenant_id,name,duration_days,price_cents) SELECT ?,w.id,?,?,? FROM ff_workspaces w WHERE w.id=? AND ${writeAccess}`,id,name,duration,price,tenant,subject,subject).run();
   return r.meta.changes===1?json(201,{id}):json(403,{error:'Sem permissão.'});
  }
  if(resource==='contracts'&&!record){
   const b=await body(req),student=b.student_id,plan=b.plan_id,previous=b.previous_id||null;
   if(!uuid.test(student||'')||!uuid.test(plan||'')||(previous!==null&&!uuid.test(previous))||!date(b.starts_on))return json(400,{error:'Contrato inválido.'});
   const id=crypto.randomUUID(),r=await query(db,`INSERT INTO ff_contracts(id,tenant_id,student_id,plan_id,previous_id,plan_name,price_cents,starts_on,expires_on)
    SELECT ?,s.tenant_id,s.id,p.id,?,p.name,p.price_cents,?,date(?, '+'||(p.duration_days-1)||' days')
    FROM ff_students s JOIN ff_plans p ON p.tenant_id=s.tenant_id JOIN ff_workspaces w ON w.id=s.tenant_id
    WHERE s.tenant_id=? AND s.id=? AND s.status='active' AND p.id=? AND ${writeAccess}`,id,previous,b.starts_on,b.starts_on,tenant,student,plan,subject,subject).run();
   return r.meta.changes===1?json(201,{id}):json(404,{error:'Aluno ou plano não encontrado.'});
  }
  if(resource==='holidays'&&!record){
   const b=await body(req),name=str(b.name,80);if(!name||!date(b.day))return json(400,{error:'Feriado inválido.'});
   const r=await query(db,`INSERT INTO ff_holidays(tenant_id,day,name) SELECT w.id,?,? FROM ff_workspaces w WHERE w.id=? AND ${writeAccess}`,b.day,name,tenant,subject,subject).run();
   return r.meta.changes===1?json(201,{day:b.day}):json(403,{error:'Sem permissão.'});
  }
  if(resource==='deliveries'){
   const b=await body(req);
   if(record){
    if(!date(b.delivered_on))return json(400,{error:'Data inválida.'});
    const r=await query(db,`UPDATE ff_deliveries SET delivered_on=?,status='done' WHERE tenant_id=? AND id=? AND status='pending' AND received_on<=? AND EXISTS(SELECT 1 FROM ff_workspaces w WHERE w.id=ff_deliveries.tenant_id AND ${writeAccess})`,b.delivered_on,tenant,record,b.delivered_on,subject,subject).run();
    return r.meta.changes===1?json(200,{id:record,status:'done'}):json(404,{error:'Entrega pendente não encontrada ou data inválida.'});
   }
   if(!uuid.test(b.student_id||'')||!date(b.received_on))return json(400,{error:'Solicitação inválida.'});
   const holidays=await list(db,'SELECT day FROM ff_holidays WHERE tenant_id=? AND day>=? ORDER BY day',tenant,b.received_on),due=businessDue(b.received_on,holidays.map(h=>h.day)),id=crypto.randomUUID();
   const r=await query(db,`INSERT INTO ff_deliveries(id,tenant_id,student_id,received_on,due_on) SELECT ?,s.tenant_id,s.id,?,? FROM ff_students s JOIN ff_workspaces w ON w.id=s.tenant_id WHERE s.tenant_id=? AND s.id=? AND s.status='active' AND ${writeAccess}`,id,b.received_on,due,tenant,b.student_id,subject,subject).run();
   return r.meta.changes===1?json(201,{id,due_on:due}):json(404,{error:'Aluno não encontrado.'});
  }
  if(resource==='students'){
   const b=await body(req),name=str(b.name,100),email=b.email||null,whatsapp=b.whatsapp||null;
   if(!name||(email!==null&&(typeof email!=='string'||email.length>254||!email.includes('@')))||(whatsapp!==null&&(typeof whatsapp!=='string'||!/^\d{10,15}$/.test(whatsapp))))return json(400,{error:'Dados inválidos.'});
   if(record){
    const r=await query(db,`UPDATE ff_students SET name=?,email=?,whatsapp=? WHERE tenant_id=? AND id=? AND EXISTS(SELECT 1 FROM ff_workspaces w WHERE w.id=ff_students.tenant_id AND ${writeAccess})`,name,email,whatsapp,tenant,record,subject,subject).run();
    return r.meta.changes===1?json(200,{id:record,name}):json(404,{error:'Aluno não encontrado.'});
   }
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
