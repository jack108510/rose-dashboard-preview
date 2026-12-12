import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../workground/index.html',import.meta.url),'utf8');
const start=html.indexOf('    function notificationReadKey()');
const end=html.indexOf('    let activeSettingsTab=',start);
assert.ok(start>=0&&end>start);
const source=html.slice(start,end);
function fixture(){
  const storage=new Map(),elements=new Map(),opened=[];
  for(const id of ['notificationWrap','notificationToggle','notificationPanel','notificationList','notificationCount','notificationsReadAll'])elements.set(id,{hidden:true,textContent:'',innerHTML:'',dataset:{},listeners:{},addEventListener(type,fn){this.listeners[type]=fn},setAttribute(){}});
  const context={accountValidated:true,swiftDemo:false,roseAccountProfile:{account:{email:'first@example.test',createdAt:'2026-12-12T10:00:00Z'}},settings:{},notificationConnectionRecords:[],workflows:[],workflowRunHistory:new Map(),emailApprovals:[],reviewNotifications:[],window:{},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},document:{getElementById:id=>elements.get(id),addEventListener(){}},esc:String,timeAgo:()=> 'Today',showSection:name=>opened.push(name)};
  vm.createContext(context);
  vm.runInContext("let activeSettingsTab='website';"+source+';this.selectedTab=()=>activeSettingsTab;',context);
  return {context,elements,storage,opened};
}

test('every signed-in account has one stable Claude welcome item; previews and signed-out visitors do not',()=>{
  const {context}=fixture();
  const events=context.notificationEvents();
  assert.equal(events.length,1);
  assert.equal(events[0].title,'Use Rose in Claude');
  assert.equal(events[0].target,'Claude');
  assert.equal(context.notificationEvents()[0].id,events[0].id);
  context.swiftDemo=true;assert.equal(context.notificationEvents().length,0);
  context.swiftDemo=false;context.accountValidated=false;assert.equal(context.notificationEvents().length,0);
});

test('click opens Claude setup and marks the item read without sharing read state between accounts',()=>{
  const {context,elements,opened}=fixture();
  context.renderNotificationCenter();
  assert.equal(elements.get('notificationCount').hidden,false);
  assert.equal(elements.get('notificationCount').textContent,'1');
  context.wireNotificationCenter();
  const item={dataset:{notificationId:'welcome:claude-setup:v1',notificationTarget:'Claude'},classList:{contains:()=>false}};
  elements.get('notificationPanel').listeners.click({target:{closest:selector=>selector==='[data-notification-id]'?item:null}});
  assert.deepEqual(opened,['Settings']);
  assert.equal(context.selectedTab(),'claude');
  assert.equal(elements.get('notificationCount').hidden,true);
  context.renderNotificationCenter();assert.equal(elements.get('notificationCount').hidden,true);
  context.roseAccountProfile.account.email='second@example.test';
  context.renderNotificationCenter();assert.equal(elements.get('notificationCount').hidden,false);
  context.roseAccountProfile.account.email='first@example.test';
  context.renderNotificationCenter();assert.equal(elements.get('notificationCount').hidden,true);
});
