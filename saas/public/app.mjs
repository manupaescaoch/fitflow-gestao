const $=id=>document.getElementById(id);
const icons={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',people:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M21 21v-2a4 4 0 0 0-3-3.9 M16 3.2a4 4 0 0 1 0 7.6',calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M12 7v5l3 2',settings:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',logout:'M10 17l5-5-5-5 M15 12H3 M15 4h5v16h-5'};
for(const el of document.querySelectorAll('[data-icon]')){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',icons[el.dataset.icon]||'');svg.append(path);el.append(svg);
}
const pages={overview:['Visão geral','Acompanhe sua consultoria'],students:['Alunos','Cadastre e acompanhe seus alunos'],cycles:['Entrega de treinos','Confirme a entrega para iniciar o ciclo'],followups:['Acompanhamentos','Organize os contatos previstos'],settings:['Consultorias','Gerencie seus espaços de trabalho']};
const stages={D7:'Primeiro contato',D15:'Segundo contato',D21:'Terceiro contato',D30:'Feedback mensal'};
const statuses={active:'Ativo',paused:'Pausado',closed:'Encerrado',draft:'Rascunho',pending:'Pendente',done:'Realizado',error:'Erro',cancelled:'Cancelado'};
let spaces=[],active=null,data={students:[],cycles:[],jobs:[]},ready=false,loading=true,seq=0,expanded=false,page='overview',groupManuallyChanged=false;
const msg=(s,error=false)=>{const el=$('message');el.textContent=s;el.hidden=!s;el.classList.toggle('error',error)};
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):s||'—';
const node=(tag,text='',className='')=>{const el=document.createElement(tag);el.textContent=text;if(className)el.className=className;return el};
const badge=status=>node('span',statuses[status]||status||'—','tag '+(['active','draft'].includes(status)?status:''));
async function api(path,body){
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 let x;try{x=await r.json()}catch{throw Error('Não foi possível conectar à homologação.')}
 if(!r.ok)throw Error(x.error||'Falha');return x;
}
function openGroup(value){expanded=value;$('managementToggle').setAttribute('aria-expanded',String(value));$('managementLinks').classList.toggle('open',value);$('managementLinks').inert=!value}
function menu(value){$('sidebar').classList.toggle('open',value);$('menuToggle').setAttribute('aria-expanded',String(value));$('scrim').hidden=!value}
function animate(el){el.classList.remove('entering');void el.offsetWidth;el.classList.add('entering')}
function currentPage(){const x=location.hash.slice(1);return Object.hasOwn(pages,x)?x:'overview'}
function route(force=false){
 const next=currentPage(),changed=page!==next;page=next;
 $('pageTitle').textContent=pages[page][0];$('subtitle').textContent=pages[page][1];$('breadcrumb').textContent='Base Flow / '+pages[page][0];
 const related=['students','cycles','followups'].includes(page);
 $('managementToggle').classList.toggle('active',related);if(changed||force||!groupManuallyChanged){openGroup(related);groupManuallyChanged=false}
 for(const el of document.querySelectorAll('[data-page]')){if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}
 for(const view of document.querySelectorAll('[data-view]')){const show=view.dataset.view===page&&(page==='settings'?ready:!!active&&!loading);view.hidden=!show;if(show&&(changed||force))animate(view)}
 $('panel').hidden=!active||loading||page==='settings';$('empty').hidden=!(ready&&!active&&!loading&&page!=='settings');
 $('loading').hidden=!loading;$('quickAction').hidden=!(active&&!loading&&page==='overview'&&active.role!=='viewer');
 if(changed){msg('');menu(false);window.scrollTo(0,0)}
}
function list(el,items,format){
 el.replaceChildren();if(!items.length){el.append(node('li','Nenhum registro encontrado.','empty-state'));return}
 for(const item of items){const [title,sub,status]=format(item),li=node('li'),d=node('div');d.append(node('strong',title),node('small',sub));li.append(d,badge(status));el.append(li)}
}
function table(el,items,n,format){
 el.replaceChildren();if(!items.length){const row=node('tr'),cell=node('td','Nenhum registro encontrado.','empty-cell');cell.colSpan=n;row.append(cell);el.append(row);return}
 for(const item of items){const row=node('tr');for(const value of format(item)){const cell=node('td');cell.append(typeof value==='string'?document.createTextNode(value):value);row.append(cell)}el.append(row)}
}
const nameOf=id=>data.students.find(s=>s.id===id)?.name||'Aluno não carregado';
const jobName=j=>nameOf(data.cycles.find(c=>c.id===j.cycle_id)?.student_id);
function renderStudents(){const q=$('studentSearch').value.trim().toLocaleLowerCase('pt-BR');table($('students'),data.students.filter(s=>[s.name,s.email,s.whatsapp].some(v=>(v||'').toLocaleLowerCase('pt-BR').includes(q))),4,s=>[s.name,s.email||'—',s.whatsapp||'—',badge(s.status)])}
function render(){
 $('studentsCount').textContent=data.students.length;$('cyclesCount').textContent=data.cycles.length;$('jobsCount').textContent=data.jobs.length;
 list($('overviewStudents'),data.students.slice(0,5),s=>[s.name,s.email||'Aluno cadastrado',s.status]);list($('overviewJobs'),data.jobs.slice(0,5),j=>[jobName(j)+' · '+j.kind,date(j.due_on),j.status]);
 renderStudents();table($('cycles'),data.cycles,2,c=>[nameOf(c.student_id),date(c.delivered_on)]);table($('jobs'),data.jobs,4,j=>[jobName(j),j.kind+' · '+(stages[j.kind]||'Acompanhamento'),date(j.due_on),badge(j.status)]);
 $('cycleStudent').replaceChildren(...data.students.map(s=>new Option(s.name,s.id)));
 controls();
}
function controls(){
 const readOnly=!active||active.role==='viewer'||loading;
 for(const f of [$('studentForm'),$('cycleForm')])for(const el of f.elements)el.disabled=readOnly||f.dataset.saving==='true';
 $('cycleForm').querySelector('button').disabled=readOnly||!data.students.length||$('cycleForm').dataset.saving==='true';
}
async function refresh(){
 const run=++seq;active=spaces.find(w=>w.id===$('workspace').value)||null;data={students:[],cycles:[],jobs:[]};loading=!!active;
 $('mobileSpace').textContent=active?.name||'';$('roleLabel').textContent=({owner:'Administrador',coach:'Treinador',viewer:'Somente leitura'})[active?.role]||'Homologação';
 render();route(true);if(!active)return;
 const prefix='workspaces/'+active.id+'/';
 try{const [students,cycles,jobs]=await Promise.all(['students','cycles','jobs'].map(x=>api(prefix+x)));if(run!==seq)return;data={students,cycles,jobs};loading=false;render();route(true)}catch(e){if(run!==seq)return;active=null;loading=false;render();route(true);msg(e.message,true)}
}
async function load(preferred){
 spaces=await api('workspaces');$('workspace').replaceChildren(...spaces.map(w=>new Option(w.name,w.id)));if(!spaces.length)$('workspace').append(new Option('Nenhuma consultoria',''));$('workspace').disabled=!spaces.length;if(preferred)$('workspace').value=preferred;
 ready=true;await refresh();if(!active&&!location.hash){location.hash='settings'}
}
function bindForm(id,fn){$(id).addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button'),payload=Object.fromEntries(new FormData(form));form.dataset.saving='true';btn.disabled=true;
 try{await fn(payload);form.reset();msg('Registro concluído.')}catch(err){msg(err.message,true)}finally{delete form.dataset.saving;if(id==='workspaceForm')btn.disabled=false;else controls()}
})}
bindForm('workspaceForm',async b=>{const w=await api('workspaces',b);await load(w.id);location.hash='overview'});
bindForm('studentForm',async b=>{if(!active)return;const id=active.id;await api('workspaces/'+id+'/students',b);if(active?.id===id)await refresh()});
bindForm('cycleForm',async b=>{if(!active)return;const id=active.id;await api('workspaces/'+id+'/cycles',b);if(active?.id===id)await refresh()});
$('workspace').onchange=()=>{msg('');refresh()};$('studentSearch').oninput=renderStudents;$('logout').onclick=()=>location.assign('/cdn-cgi/access/logout');
$('managementToggle').onclick=()=>{groupManuallyChanged=true;openGroup(!expanded)};
$('menuToggle').onclick=()=>menu(!$('sidebar').classList.contains('open'));$('scrim').onclick=()=>menu(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open')){menu(false);$('menuToggle').focus()}});
for(const link of document.querySelectorAll('.sidebar a[href^="#"]'))link.addEventListener('click',()=>menu(false));
window.addEventListener('hashchange',()=>route());route(true);
try{const me=await api('me');$('identity').textContent=me.email;$('avatar').textContent=me.email.slice(0,2).toUpperCase();await load()}catch(e){loading=false;route(true);msg(e.message,true)}
