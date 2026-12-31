const $=id=>document.getElementById(id);
const icons={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',people:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M21 21v-2a4 4 0 0 0-3-3.9 M16 3.2a4 4 0 0 1 0 7.6',calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M12 7v5l3 2',settings:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',logout:'M10 17l5-5-5-5 M15 12H3 M15 4h5v16h-5'};
for(const el of document.querySelectorAll('[data-icon]')){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',icons[el.dataset.icon]||'');svg.append(path);el.append(svg);
}
const pages={overview:['Visão geral','Acompanhe sua consultoria'],students:['Alunos','Cadastre e acompanhe seus alunos'],cycles:['Entrega de treinos','Confirme a entrega para iniciar o ciclo'],followups:['Acompanhamentos','Organize os contatos previstos'],profile:['Perfil do aluno','Histórico individual'],agenda:['Agenda','Entregas, renovações e acompanhamentos'],plans:['Planos e contratos','Gerencie planos e vencimentos'],settings:['Consultorias','Gerencie seus espaços de trabalho']};
const stages={D7:'Primeiro contato',D15:'Segundo contato',D21:'Terceiro contato',D30:'Feedback mensal'};
const statuses={active:'Ativo',paused:'Pausado',closed:'Encerrado',draft:'Rascunho',pending:'Pendente',done:'Realizado',error:'Erro',cancelled:'Cancelado',renewed:'Renovado',expired:'Vencido'};
let selectedStudent=null,profileSeq=0,agendaSeq=0;
let spaces=[],active=null,data={students:[],cycles:[],jobs:[],plans:[],contracts:[],deliveries:[],holidays:[]},ready=false,loading=true,seq=0,expanded=false,page='overview',groupManuallyChanged=false;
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
function currentPage(){const x=location.hash.slice(1).split('/')[0];return Object.hasOwn(pages,x)?x:'overview'}
function route(force=false){
 const next=currentPage(),changed=page!==next;page=next;
 $('pageTitle').textContent=pages[page][0];$('subtitle').textContent=pages[page][1];$('breadcrumb').textContent='Base Flow / '+pages[page][0];
 const related=['students','cycles','followups','profile'].includes(page);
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
function renderStudents(){const q=$('studentSearch').value.trim().toLocaleLowerCase('pt-BR');table($('students'),data.students.filter(s=>[s.name,s.email,s.whatsapp].some(v=>(v||'').toLocaleLowerCase('pt-BR').includes(q))),5,s=>{const a=node('a','Abrir perfil');a.href='#profile/'+s.id;return [s.name,s.email||'—',s.whatsapp||'—',badge(s.status),a]})}
function render(){
 $('studentsCount').textContent=data.students.length;$('cyclesCount').textContent=data.cycles.length;$('jobsCount').textContent=data.jobs.length;
 list($('overviewStudents'),data.students.slice(0,5),s=>[s.name,s.email||'Aluno cadastrado',s.status]);list($('overviewJobs'),data.jobs.slice(0,5),j=>[jobName(j)+' · '+j.kind,date(j.due_on),j.status]);
 renderStudents();table($('cycles'),data.cycles,2,c=>[nameOf(c.student_id),date(c.delivered_on)]);table($('jobs'),data.jobs,4,j=>[jobName(j),j.kind+' · '+(stages[j.kind]||'Acompanhamento'),date(j.due_on),badge(j.status)]);
 $('cycleStudent').replaceChildren(...data.students.map(s=>new Option(s.name,s.id)));
 const money=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 table($('planRows'),data.plans,3,p=>[p.name,String(p.duration_days),money(p.price_cents)]);
 table($('contractRows'),data.contracts,6,c=>[nameOf(c.student_id),c.plan_name,money(c.price_cents),date(c.starts_on),date(c.expires_on),badge(c.status==='active'&&c.expires_on<localToday()?'expired':c.status)]);
 table($('deliveryRows'),data.deliveries,3,d=>[nameOf(d.student_id),date(d.due_on),badge(d.status)]);
 table($('holidayRows'),data.holidays,2,h=>[date(h.day),h.name]);
 for(const id of ['deliveryStudent','contractStudent'])$(id).replaceChildren(...data.students.filter(s=>s.status==='active').map(s=>new Option(s.name,s.id)));
 $('contractPlan').replaceChildren(...data.plans.map(p=>new Option(p.name,p.id)));
 $('completeRequest').replaceChildren(...data.deliveries.filter(d=>d.status==='pending').map(d=>new Option(nameOf(d.student_id)+' · '+date(d.due_on),d.id)));
 renewalOptions();
 controls();
}
function renewalOptions(){
 $('contractPrevious').replaceChildren(new Option('Novo contrato',''),...data.contracts.filter(c=>c.student_id===$('contractStudent').value&&c.status==='active').map(c=>new Option(c.plan_name+' · '+date(c.expires_on),c.id)));
}
const localToday=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Recife'});
const shift=(v,n)=>{const d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
$('agendaFrom').value=shift(localToday(),-7);$('agendaTo').value=shift(localToday(),30);
async function readAgenda(){
 const run=++agendaSeq,id=active?.id;if(!id)return;
 const from=$('agendaFrom').value,to=$('agendaTo').value;
 $('agendaRows').replaceChildren();
 try{const rows=await api('workspaces/'+id+'/agenda?'+new URLSearchParams({from,to}));if(run===agendaSeq&&active?.id===id)table($('agendaRows'),rows,4,x=>[date(x.day),x.student_name,x.kind,badge(x.status)])}catch(e){if(run===agendaSeq&&active?.id===id)msg(e.message,true)}
}
async function readProfile(){
 const id=active?.id,student=location.hash.split('/')[1],run=++profileSeq;selectedStudent=null;
 $('profileName').textContent='Perfil do aluno';$('profileStatus').textContent='Carregando...';$('profileForm').reset();
 for(const k of ['profileContracts','profileDeliveries','profileCycles','profileJobs'])$(k).replaceChildren();controls();
 if(!id||!student)return;
 try{const x=await api('workspaces/'+id+'/profile/'+encodeURIComponent(student));if(run!==profileSeq||active?.id!==id||page!=='profile')return;
 selectedStudent=x.student.id;$('profileName').textContent=x.student.name;$('profileStatus').textContent=statuses[x.student.status]||x.student.status;
 for(const k of ['name','email','whatsapp'])$('profileForm').elements.namedItem(k).value=x.student[k]||'';
 table($('profileContracts'),x.contracts,3,c=>[c.plan_name,date(c.expires_on),badge(c.status==='active'&&c.expires_on<localToday()?'expired':c.status)]);
 table($('profileDeliveries'),x.deliveries,4,d=>[date(d.received_on),date(d.due_on),date(d.delivered_on),badge(d.status)]);
 table($('profileCycles'),x.cycles,1,c=>[date(c.delivered_on)]);
 table($('profileJobs'),x.jobs,3,j=>[j.kind,date(j.due_on),badge(j.status)]);controls();
 }catch(e){if(run===profileSeq&&active?.id===id&&page==='profile'){$('profileStatus').textContent='Perfil indisponível';msg(e.message,true)}}
}
function controls(){
 const readOnly=!active||active.role==='viewer'||loading;
 for(const f of ['studentForm','cycleForm','profileForm','holidayForm','planForm','contractForm','deliveryForm','completeForm'].map($))for(const el of f.elements)el.disabled=readOnly||f.dataset.saving==='true';
 $('cycleForm').querySelector('button').disabled=readOnly||!data.students.length||$('cycleForm').dataset.saving==='true';
 for(const [form,ok] of [['profileForm',!!selectedStudent],['contractForm',!!$('contractStudent').value&&!!$('contractPlan').value],['deliveryForm',!!$('deliveryStudent').value],['completeForm',!!$('completeRequest').value]])$(form).querySelector('button').disabled=readOnly||!ok||$(form).dataset.saving==='true';
}
async function refresh(){
 const run=++seq;profileSeq++;agendaSeq++;selectedStudent=null;for(const k of ['profileContracts','profileDeliveries','profileCycles','profileJobs','agendaRows'])$(k).replaceChildren();$('profileForm').reset();active=spaces.find(w=>w.id===$('workspace').value)||null;data={students:[],cycles:[],jobs:[],plans:[],contracts:[],deliveries:[],holidays:[]};loading=!!active;
 $('mobileSpace').textContent=active?.name||'';$('roleLabel').textContent=({owner:'Administrador',coach:'Treinador',viewer:'Somente leitura'})[active?.role]||'Homologação';
 render();route(true);if(!active)return;
 const prefix='workspaces/'+active.id+'/';
 try{const keys=['students','cycles','jobs','plans','contracts','deliveries','holidays'],results=await Promise.all(keys.map(x=>api(prefix+x)));if(run!==seq)return;data=Object.fromEntries(keys.map((k,i)=>[k,results[i]]));loading=false;render();route(true);if(page==='profile')await readProfile();if(page==='agenda')await readAgenda()}catch(e){if(run!==seq)return;active=null;loading=false;render();route(true);msg(e.message,true)}
}
async function load(preferred){
 spaces=await api('workspaces');$('workspace').replaceChildren(...spaces.map(w=>new Option(w.name,w.id)));if(!spaces.length)$('workspace').append(new Option('Nenhuma consultoria',''));$('workspace').disabled=!spaces.length;if(preferred)$('workspace').value=preferred;
 ready=true;await refresh();if(!active&&!location.hash){location.hash='settings'}
}
function bindForm(id,fn){$(id).addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button'),payload=Object.fromEntries(new FormData(form));form.dataset.saving='true';btn.disabled=true;
 try{await fn(payload);if(id!=='profileForm')form.reset();msg('Registro concluído.')}catch(err){msg(err.message,true)}finally{delete form.dataset.saving;if(id==='workspaceForm')btn.disabled=false;else controls()}
})}
bindForm('workspaceForm',async b=>{const w=await api('workspaces',b);await load(w.id);location.hash='overview'});
bindForm('studentForm',async b=>{if(!active)return;const id=active.id;await api('workspaces/'+id+'/students',b);if(active?.id===id)await refresh()});
bindForm('cycleForm',async b=>{if(!active)return;const id=active.id;await api('workspaces/'+id+'/cycles',b);if(active?.id===id)await refresh()});
const save=async(path,b)=>{const id=active?.id;if(!id)throw Error('Selecione uma consultoria');await api('workspaces/'+id+'/'+path,b);if(active?.id===id)await refresh()};
bindForm('planForm',b=>save('plans',{name:b.name,duration_days:Number(b.duration_days),price_cents:Math.round(Number(b.price)*100)}));
bindForm('contractForm',b=>save('contracts',b));
bindForm('holidayForm',b=>save('holidays',b));
bindForm('deliveryForm',b=>save('deliveries',b));
bindForm('completeForm',b=>save('deliveries/'+encodeURIComponent(b.request_id),{delivered_on:b.delivered_on}));
bindForm('profileForm',b=>save('students/'+encodeURIComponent(selectedStudent),b));
$('agendaForm').onsubmit=e=>{e.preventDefault();readAgenda()};
$('contractStudent').onchange=()=>{renewalOptions();controls()};
$('workspace').onchange=()=>{msg('');refresh()};$('studentSearch').oninput=renderStudents;$('logout').onclick=()=>location.assign('/cdn-cgi/access/logout');
$('managementToggle').onclick=()=>{groupManuallyChanged=true;openGroup(!expanded)};
$('menuToggle').onclick=()=>menu(!$('sidebar').classList.contains('open'));$('scrim').onclick=()=>menu(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open')){menu(false);$('menuToggle').focus()}});
for(const link of document.querySelectorAll('.sidebar a[href^="#"]'))link.addEventListener('click',()=>menu(false));
window.addEventListener('hashchange',()=>{route();if(page==='profile')readProfile();if(page==='agenda')readAgenda()});route(true);
try{const me=await api('me');$('identity').textContent=me.email;$('avatar').textContent=me.email.slice(0,2).toUpperCase();await load()}catch(e){loading=false;route(true);msg(e.message,true)}
