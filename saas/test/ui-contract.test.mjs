import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../public/'+f,import.meta.url),'utf8');
const html=read('index.html'),js=read('app.mjs'),css=read('style.css');
test('Base Flow static UI contract: brand, unique DOM IDs, page routes, existing form targets',()=>{
 assert.match(html,/<title>Base Flow \| Gestão para treinadores<\/title>/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),'Missing #'+m[1]);
 for(const page of ['overview','students','cycles','followups','settings']){
  assert.ok(html.includes('data-page="'+page+'"'));
  assert.ok(html.includes('data-view="'+page+'"'));
 }
 for(const name of ['workspaceForm','studentForm','cycleForm','profileForm','agendaForm','deliveryForm','completeForm','holidayForm','contractForm','planForm'])assert.ok(ids.includes(name));
});
test('motion and responsive styles retain mobile and reduced-motion contracts',()=>{
 assert.match(css,/animation:enter \.55s cubic-bezier\(\.2,\.7,\.2,1\)/);
 assert.match(css,/translateY\(10px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(html,/aria-controls="managementLinks"/);
 assert.match(js,/\$\('managementLinks'\)\.inert=!value/);
});

test('V0.3 pages, profile routing and agenda are present without modifying the motion contract',()=>{
 for(const page of ['profile','agenda','plans'])assert.ok(html.includes('data-view="'+page+'"'));
 for(const page of ['agenda','plans'])assert.ok(html.includes('data-page="'+page+'"'));
 assert.match(js,/#profile\//);assert.match(js,/agenda\?/);
});
