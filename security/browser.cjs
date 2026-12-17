// No network. Use the real UIs with a small test-only transport into PostgreSQL.
const {chromium}=require('playwright');
const {createTestDB,pwd}=require('./fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const adapter=()=>{
  window.supabase={createClient(url,key,options){
    const token=options.global?.headers?.['x-tamkeen-session'];
    return {
      rpc:(fn,args)=>window.fixtureRpc(token,fn,args||{}),
      from(table){
        const chain={};
        for(const m of ['select','eq','order','limit','or','is','in','upsert','update','delete','maybeSingle','insert'])
          chain[m]=(...args)=>{if(m==='select')chain.cols=args[0];return chain};
        chain.then=(resolve,reject)=>window.fixtureRead(token,table,chain.cols).then(resolve,reject);
        return chain;
      }
    };
  }};
};
async function main(){
 const db=await createTestDB(),errors=[];
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try{
 const p=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:950}});
 p.setDefaultTimeout(4000);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 const withHeader=async(token,action)=>db.transaction(async tx=>{
   await tx.query("select set_config('request.headers',$1,true)",[JSON.stringify(token?{'x-tamkeen-session':token}:{})]);
   return action(tx);
 });
 await p.exposeFunction('fixtureRpc',async(token,fn,args)=>{
   const names={tamkeen_me:[],tamkeen_login:['p_username','p_password','p_replacement'],tamkeen_logout:[],
    tamkeen_account:['p_id','p_data'],check_registration_duplicates:['p_records','p_check_household'],
    citizen_workspace_self_service:['p_manager_id','p_national_id','p_phone','p_dob','p_changes']};
   assert.ok(Object.hasOwn(names,fn));
   const values=names[fn].map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k]);
   try{
     const data=await withHeader(token,async tx=>(await tx.query('select public.'+fn+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as val',values)).rows[0].val);
     return {data,error:null};
   }catch(e){errors.push(fn+': '+e.message);return {error:{message:e.message,code:e.code}}}
 });
 await p.exposeFunction('fixtureRead',async(token,table,cols)=>{
   if(table!=='app_users'&&table!=='donors')return {data:[],error:null};
   if(!token)throw Error('Missing session');
   const query=table==='app_users'?'select id,username,full_name,role,manager_id,is_active from app_users':'select id,manager_id,description as name from donors';
   if(table==='app_users')assert.ok(!cols.includes('password')&&cols!=='*');
   return {data:await withHeader(token,async tx=>(await tx.query(query)).rows),error:null};
 });
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.tailwindcss.com' && process.env.TAMKEEN_TAILWIND)return r.fulfill({path:process.env.TAMKEEN_TAILWIND});
   if(u.hostname==='cdn.tailwindcss.com') return r.fulfill({contentType:'application/javascript',body:"const style=document.createElement('style');style.textContent='.hidden,[hidden]{display:none!important}';document.head.appendChild(style)"});
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase'))return r.fulfill({contentType:'application/javascript',body:'('+adapter.toString()+')()'});
   if(u.hostname!=='localhost')return r.abort();
   const root=u.port==='8001'?path.resolve(__dirname,'../../المواطن'):path.resolve(__dirname,'..');
   const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   return file.startsWith(root+path.sep)&&fs.existsSync(file)?r.fulfill({path:file}):r.abort();
 });
 await p.goto('http://localhost:8000/');
 const click=s=>p.locator(s).first().click(),fill=(id,v)=>p.fill('#'+id,v);
 const login=async (id,password=pwd)=>{
   await fill('loginUsername',id);await fill('loginPassword',password);await click('#loginSubmitBtn');
 };
 const loggedIn=()=>p.waitForSelector('body[data-authenticated]');
 const logout=async()=>{await click('#mobileMenuLogoutBtn');await p.waitForSelector('#loginUsername')};
 await login('first','not-valid');await p.waitForSelector('#loginErrorMsg:visible');
 await login('first');await loggedIn();await click('#nav-mobile-users');
 await click('#openAddUserModalBtn');await fill('newUserFullName','Agent');await fill('newUserUsername','agent1');
 await fill('newUserPassword',pwd);await click('#addUserForm button[type=submit]');
 await p.waitForSelector('#addUserModal',{state:'hidden'});
 assert.deepEqual((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",[pwd])).rows,[{ok:'true'}]);
 const userRow=p.locator('.user-management-row').filter({hasText:'agent1'});
 await userRow.locator('[data-action=chg-user-pwd]:visible').click();
 await fill('editUserFullName','Updated agent');
 await click('#changePasswordForm button[type=submit]');
 await p.waitForSelector('#changePasswordModal',{state:'hidden'});
 await userRow.getByText('Updated agent').waitFor();
 await userRow.locator('[data-action=toggle-user-active]:visible').click();
 await userRow.getByText('موقوف',{exact:true}).waitFor();
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",[pwd])).rows[0].ok,'false');
 await userRow.locator('[data-action=toggle-user-active]:visible').click();
 await userRow.getByText('نشط',{exact:true}).waitFor();
 await p.reload();await loggedIn();await click('#syncStatusIndicator');
 await click('#nav-mobile-donors');await p.waitForSelector('[data-action=view-donor][data-id=DA]:visible');
 assert.equal(await p.locator('[data-action=view-donor][data-id=DB]').count(),0);
 await logout();await login('agent1');await loggedIn();
 assert.equal(await p.isVisible('#nav-mobile-users'),false);
 assert.equal(await p.isVisible('#nav-mobile-addons'),false);
 await logout();await login('first');await loggedIn();
 await click('#nav-mobile-users');await click('#syncStatusIndicator');
 await userRow.locator('[data-action=delete-user]:visible').click();
 await click('#confirmDeleteExecuteBtn');
 await userRow.waitFor({state:'detached'});
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",[pwd])).rows[0].ok,'false');
 await logout();await login('legacy');await loggedIn();
 assert.equal(await p.isVisible('#nav-mobile-users'),true);
 await logout();await login('second');await loggedIn();
 await click('#syncStatusIndicator');await click('#nav-mobile-donors');
 await p.waitForSelector('[data-action=view-donor][data-id=DB]:visible');
 assert.equal(await p.locator('[data-action=view-donor][data-id=DA]').count(),0);
 await logout();
 console.log('PASS: browser login, employee CRUD and activation, restore, scoped sync, role visibility, account switching');
 await db.query("insert into self_registrations(manager_id,national_id,full_name,phone,dob,request_type,status) values('A','123456789','Family','0590000000','1990-01-01','new','pending')");
 await p.goto('http://localhost:8001/?m=A');
 const check=await p.evaluate(async()=>{
   const app=window.CitizenApp;
   return [app.config.ACTIVE_MANAGER_ID,(await app.api.rpcVerifyCitizenUpdate('123456789','0590000000','1990-01-01')).verified];
 });
 assert.deepEqual(check,['A',true]);
 assert.deepEqual(errors,[]);
 console.log('PASS: local citizen page, region URL and verified RPC');
 }finally{await browser.close();await db.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});

