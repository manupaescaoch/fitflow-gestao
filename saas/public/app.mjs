const $=id=>document.getElementById(id),msg=s=>{$('message').textContent=s};
let spaces=[],active=null;
async function api(path,data){
 const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'content-type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 const x=await r.json();if(!r.ok)throw Error(x.error||'Falha');return x;
}
function fill(el,items,format){el.replaceChildren(...items.map(x=>{let o=document.createElement('li');o.textContent=format(x);return o}));}
async function refresh(){
 const id=$('workspace').value;active=spaces.find(w=>w.id===id);$('panel').hidden=true;$('students').replaceChildren();$('jobs').replaceChildren();$('cycleStudent').replaceChildren();if(!active)return;
 const prefix='workspaces/'+active.id+'/';
 const [students,cycles,jobs]=await Promise.all(['students','cycles','jobs'].map(x=>api(prefix+x)));
 if(active?.id!==id)return;$('panel').hidden=false;
 $('studentsCount').textContent=students.length;$('cyclesCount').textContent=cycles.length;$('jobsCount').textContent=jobs.length;
 fill($('students'),students,x=>x.name+' · '+x.status);fill($('jobs'),jobs,x=>x.kind+' · '+x.due_on+' · '+x.status);
 $('cycleStudent').replaceChildren(...students.map(s=>new Option(s.name,s.id)));
 const readOnly=active.role==='viewer';
 for(const f of [$('studentForm'),$('cycleForm')])for(const el of f.elements)el.disabled=readOnly;
 $('cycleForm').querySelector('button').disabled=readOnly||!students.length;
}
async function load(preferred){spaces=await api('workspaces');$('workspace').replaceChildren(...spaces.map(w=>new Option(w.name,w.id)));if(preferred)$('workspace').value=preferred;await refresh()}
function form(id,fn){$(id).addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');btn.disabled=true;try{await fn(Object.fromEntries(new FormData(form)));form.reset();msg('Registro concluído.');}catch(err){msg(err.message)}finally{btn.disabled=false}})}
form('workspaceForm',async b=>{const w=await api('workspaces',b);await load(w.id)});
form('studentForm',async b=>{if(!active)return;await api('workspaces/'+active.id+'/students',b);await refresh()});
form('cycleForm',async b=>{if(!active)return;await api('workspaces/'+active.id+'/cycles',b);await refresh()});
$('workspace').onchange=()=>refresh().catch(e=>msg(e.message));
$('logout').onclick=()=>location.assign('/cdn-cgi/access/logout');
try{const me=await api('me');$('identity').textContent=me.email;await load()}catch(e){msg(e.message)}
