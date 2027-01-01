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
        if(table==='campaign_links'){
          const q={};
          const link={};
          for(const m of ['select','eq','order','limit','maybeSingle','update','insert'])
            link[m]=(...a)=>{if(m==='eq')q[a[0]]=a[1];else q[m]=a[0]??true;return link};
          link.then=(resolve,reject)=>window.portalQuery(token,q).then(resolve,reject);
          return link;
        }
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
   const names={tamkeen_portal_region:['p_manager_id'],tamkeen_me:[],tamkeen_login:['p_username','p_password','p_replacement'],tamkeen_logout:[],
    tamkeen_account:['p_id','p_data'],check_registration_duplicates:['p_records','p_check_household'],
    citizen_workspace_self_service:['p_manager_id','p_national_id','p_phone','p_dob','p_changes']};
   assert.ok(Object.hasOwn(names,fn));
   const values=names[fn].map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k]);
   try{
     const data=await withHeader(token,async tx=>(await tx.query('select public.'+fn+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as val',values)).rows[0].val);
     return {data,error:null};
   }catch(e){errors.push(fn+': '+e.message);return {error:{message:e.message,code:e.code}}}
 });
 const notices=new Map([['main',{manager_id:'main',topic_title:'إعلان عام'}],['B',{manager_id:'B',topic_title:'إعلان آخر'}]]);
 await p.exposeFunction('portalQuery',async(token,q)=>{
   if(q.insert||q.update){
     assert.ok(token);
     const entry=q.insert?.[0]||{...notices.get(q.manager_id),...q.update};
     notices.set(entry.manager_id,entry);
     return {data:{id:entry.id},error:null};
   }
   const item=notices.get(q.manager_id);
   return {data:q.maybeSingle?item||null:item?[item]:[],error:null};
 });
 await p.exposeFunction('fixtureRead',async(token,table,cols)=>{
   if(table==='manager_workspaces' && token)return {data:await withHeader(token,async tx=>(await tx.query('select * from manager_workspaces')).rows),error:null};
   if(process.env.TAMKEEN_XLSX && table==='self_registrations' && token){
     const records=Array.from({length:65},(_,i)=>({
       id:i+1,manager_id:'A',national_id:String(i+1).padStart(9,'0'),phone:'٠٥٩٠٠٠٠٠٠٠',
       full_name:'أسرة تجريبية '+i,request_type:'new',family_size:3,spouse_id:'000002222',
       family_members:[{full_name:'طفل تجريبي',national_id:'000001111'}],notes:'=1+2'
     }));
     return {data:[...records,{id:100,manager_id:'B',full_name:'منطقة أخرى',national_id:'999999999'}],error:null};
   }
   if(table!=='app_users'&&table!=='donors')return {data:[],error:null};
   if(!token)throw Error('Missing session');
   const query=table==='app_users'?'select id,username,full_name,role,manager_id,is_active from app_users':'select id,manager_id,description as name from donors';
   if(table==='app_users')assert.ok(!cols.includes('password')&&cols!=='*');
   return {data:await withHeader(token,async tx=>(await tx.query(query)).rows),error:null};
 });
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(process.env.TAMKEEN_XLSX && u.pathname.includes('/xlsx@'))return r.fulfill({path:process.env.TAMKEEN_XLSX});
   if(u.hostname==='cdn.tailwindcss.com' && process.env.TAMKEEN_TAILWIND)return r.fulfill({path:process.env.TAMKEEN_TAILWIND});
   if(u.hostname==='cdn.tailwindcss.com') return r.fulfill({contentType:'application/javascript',body:"const style=document.createElement('style');style.textContent='.hidden,[hidden]{display:none!important}';document.head.appendChild(style)"});
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase'))return r.fulfill({contentType:'application/javascript',body:'('+adapter.toString()+')()'});
   if(u.hostname==='cdnjs.cloudflare.com' && u.pathname.endsWith('/qrcode.min.js') && process.env.TAMKEEN_QR)
     return r.fulfill({path:path.join(process.env.TAMKEEN_QR,'qr.js')});
   if(u.origin==='https://jalalhmd002-collab.github.io' && u.pathname.startsWith('/mwaten/')){
     u.hostname='localhost';u.port='8001';u.pathname=u.pathname.slice('/mwaten'.length);
   }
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
 const savedLogin=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('tamkeen_manager_session_v1')));
 const rememberPressed=()=>p.getAttribute('#rememberLogin','aria-pressed');
 for (const width of [320,390,1440]) {
   await p.setViewportSize({width,height:800});
   await p.locator("#rememberLogin").click({trial:true});await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))));
   const save=await p.locator('#rememberLogin').boundingBox();
   const enter=await p.locator('#loginSubmitBtn').boundingBox();
   console.log(width,save,enter);assert.ok(Math.abs(save.y-enter.y)<2 && save.width<enter.width && save.height>=44);
   assert.ok(await p.locator('#loginForm').evaluate(el=>el.scrollWidth<=el.clientWidth));
 }
 await p.setViewportSize({width:1440,height:950});
 assert.equal(await rememberPressed(),'false');
 await p.evaluate(()=>{
   window.PasswordCredential=class {constructor(data){Object.assign(this,data,{type:'password'})}};
   navigator.credentials.store=async cred=>{window.savedTestCredential=cred};
 });
 await click('#rememberLogin');
 assert.equal(await rememberPressed(),'true');
 assert.equal(await p.locator('#rememberLogin').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(136, 19, 55)');
 await click('#rememberLogin');
 assert.equal(await rememberPressed(),'false');
 await click('#rememberLogin');
 console.log('PASS: compact save toggle beside login at 320, 390 and 1440px');
 await login('first','not-valid');await p.waitForSelector('#loginErrorMsg:visible');
 assert.equal(await savedLogin(),null);
 await login('first');await loggedIn();
 await p.waitForFunction(()=>localStorage.getItem('tamkeen_manager_session_v1'));
 await p.waitForFunction(()=>window.savedTestCredential?.id==='first');
 assert.deepEqual(Object.keys(await savedLogin()).sort(),['expires_at','token']);
 await p.evaluate(()=>sessionStorage.clear());
 await p.reload();await loggedIn();
 await logout();assert.equal(await savedLogin(),null);
 await p.reload();await p.waitForSelector('#loginSubmitBtn:enabled');
 assert.equal(await rememberPressed(),'false');
 await p.evaluate(password=>{
   window.PasswordCredential=class {};
   navigator.credentials.get=async opts=>{
     if(opts.mediation!=='required'||!opts.password)throw Error('Expected browser approval');
     return {type:'password',id:'first',password};
   };
 },pwd);
 await login('second','');await p.waitForSelector('#loginErrorMsg:visible');
 assert.equal(await p.locator('body[data-authenticated]').count(),0);
 await login('first','');await loggedIn();
 await logout();
 await p.evaluate(()=>{navigator.credentials.get=async()=>null});
 await login('first','');await p.waitForSelector('#loginErrorMsg:visible');
 assert.equal(await p.locator('body[data-authenticated]').count(),0);
 console.log('PASS: saved credential matching, mismatch rejection and cancellation');
 console.log('PASS: opt-in session restore, unsuccessful login and logout cleanup');
 await login('first');await loggedIn();await click('#nav-mobile-users');
 await click('#openAddUserModalBtn');await fill('newUserFullName','Agent');await fill('newUserUsername','agent1');
 await fill('newUserPassword','abcde');
 assert.equal(await p.locator('#newUserPassword').evaluate(el=>el.validity.tooShort),true);
 await fill('newUserPassword','abcde6');await click('#addUserForm button[type=submit]');
 await p.waitForSelector('#addUserModal',{state:'hidden'});
 assert.deepEqual((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",['abcde6'])).rows,[{ok:'true'}]);
 const userRow=p.locator('.user-management-row').filter({hasText:'agent1'});
 await userRow.locator('[data-action=chg-user-pwd]:visible').click();
 await fill('editUserFullName','Updated agent');
 await fill('chgPwdNewInput','abcde');
 assert.equal(await p.locator('#chgPwdNewInput').evaluate(el=>el.validity.tooShort),true);
 await fill('chgPwdNewInput','bcdef7');await fill('chgPwdConfirmInput','bcdef7');
 await click('#changePasswordForm button[type=submit]');
 await p.waitForSelector('#changePasswordModal',{state:'hidden'});
 await userRow.getByText('Updated agent').waitFor();
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",['bcdef7'])).rows[0].ok,'true','changed password');
 await userRow.locator('[data-action=toggle-user-active]:visible').click();
 await userRow.getByText('موقوف',{exact:true}).waitFor();
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",['bcdef7'])).rows[0].ok,'false');
 await userRow.locator('[data-action=toggle-user-active]:visible').click();
 await userRow.getByText('نشط',{exact:true}).waitFor();
 await p.reload();await loggedIn();await click('#syncStatusIndicator');
 if(process.env.TAMKEEN_XLSX){
   await click('#nav-mobile-self-registrations');
   await p.waitForSelector('#selfRegTableBody tr',{state:'attached'});
   const exportFile=async(count,name)=>{
     await click('#exportSelfRegExcelBtn');
     assert.ok((await p.innerText('#confirmExportMsg')).includes(String(count)));
     const file=p.waitForEvent('download',{timeout:6000});
     await click('#confirmExportExecuteBtn');
     const download=await file;
     assert.match(download.suggestedFilename(),/\.xlsx$/);
     await download.saveAs(path.join(require('node:os').tmpdir(),name+'.xlsx'));
   };
   await exportFile(65,'tamkeen-reg-test');
   if(!await p.isVisible('#selfRegSearchInput')) await click('[data-toggle-drawer=selfRegToolsDrawer]');
   await fill('selfRegSearchInput','000000035');
   await click('#selfRegSearchBtn');
   await exportFile(1,'tamkeen-reg-filter-test');
   await fill('selfRegSearchInput','غير موجود إطلاقا');
   await click('#selfRegSearchBtn');
   await click('#exportSelfRegExcelBtn');
   assert.equal(await p.isVisible('#confirmExportModal'),false);
   console.log('PASS: registration exports, region and search');
 }
 await click('#nav-mobile-donors');await p.waitForSelector('[data-action=view-donor][data-id=DA]:visible');
 assert.equal(await p.locator('[data-action=view-donor][data-id=DB]').count(),0);
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",['bcdef7'])).rows[0].ok,'true','reactivated');
 await logout();await login('agent1','bcdef7');await loggedIn();
 await click('#nav-mobile-self-registrations');
 await p.waitForSelector('#tab-self-registrations:visible');
 assert.equal(await p.isVisible('#exportSelfRegExcelBtn'),false);
 await p.dispatchEvent('#exportSelfRegExcelBtn','click');
 assert.equal(await p.isVisible('#confirmExportModal'),false);
 assert.equal(await p.isVisible('#nav-mobile-users'),false);
 assert.equal(await p.isVisible('#nav-mobile-addons'),false);
 await logout();await login('first');await loggedIn();
 await click('#nav-mobile-users');await click('#syncStatusIndicator');
 await userRow.locator('[data-action=delete-user]:visible').click();
 await click('#confirmDeleteExecuteBtn');
 await userRow.waitFor({state:'detached'});
 assert.equal((await db.query("select tamkeen_login('agent1',$1)->>'ok' as ok",['bcdef7'])).rows[0].ok,'false');
 await logout();await login('legacy');await loggedIn();
 assert.equal(await p.isVisible('#nav-mobile-users'),true);
 await logout();await login('second');await loggedIn();
 await click('#syncStatusIndicator');await click('#nav-mobile-donors');
 await p.waitForSelector('[data-action=view-donor][data-id=DB]:visible');
 assert.equal(await p.locator('[data-action=view-donor][data-id=DA]').count(),0);
 await logout();
 console.log('PASS: browser login, employee CRUD and activation, restore, scoped sync, role visibility, account switching');
 await db.query("insert into self_registrations(manager_id,national_id,full_name,phone,dob,request_type,status) values('A','123456782','Family','0590000000','1990-01-01','new','pending')");
 if(process.env.TAMKEEN_QR){
   const regionId=process.env.TAMKEEN_REGION_ID || 'mgr_demo1234';
   const label='منطقة تجريبية';
   await db.exec('reset role');
   await db.query('insert into manager_workspaces(manager_id,region_name,max_staff,is_active) values($1,$2,3,true)',[regionId,label]);
   await db.query("update app_users set manager_id=$1,region_name=$2 where username='first'",[regionId,label]);
   await db.exec('set role anon');
   await login('first');await loggedIn();await click('#nav-mobile-dashboard');
   await click('#syncStatusIndicator');
   await fill('clTopicTitleInput','إعلان المنطقة الأولى');
   await fill('clExternalLinkInput','https://example.org/announcement');
   await click('#clPrimaryBtn');
   await p.waitForSelector('#clPrimaryBtn:enabled');
   await p.addScriptTag({path:path.join(process.env.TAMKEEN_QR,'tailwind.js')});
   await click('#openWelcomeModalBtn');
   await p.waitForSelector('#welcomeQrContainer img:visible');
   assert.equal(await p.innerText('#welcomeAnnouncementText'),'إعلان المنطقة الأولى');
   assert.equal(await p.getAttribute('#welcomeAnnouncementLink','href'),'https://example.org/announcement');
   assert.equal(await p.innerText('#welcomeRegion'),label);
   assert.ok(!(await p.innerText('#welcomeModal')).includes('first'));
   const lib=n=>require(path.join(process.env.TAMKEEN_QR,'node_modules',n));
   const image=lib('pngjs').PNG.sync.read(await p.locator('#welcomeQrContainer').screenshot({animations:'disabled',path:path.join(process.env.TAMKEEN_QR,'code.png')}));
   const decoded=lib('jsqr')(new Uint8ClampedArray(image.data),image.width,image.height);
   assert.equal(decoded?.data,'https://jalalhmd002-collab.github.io/mwaten/?m='+encodeURIComponent(regionId));
   await p.setViewportSize({width:360,height:800});
   const mobile=lib('pngjs').PNG.sync.read(await p.locator('#welcomeQrContainer').screenshot({animations:'disabled'}));
   assert.equal(lib('jsqr')(new Uint8ClampedArray(mobile.data),mobile.width,mobile.height)?.data,decoded.data);
   assert.equal(await p.locator('#welcomeModal').evaluate(m=>m.scrollWidth<=m.clientWidth),true);
   assert.ok(new URL(await p.getAttribute('#welcomeWhatsappShareBtn','href')).searchParams.get('text').endsWith(decoded.data));
   await p.goto(decoded.data);
   await p.waitForSelector('#topAnnouncementBanner a');
   assert.equal(await p.innerText('#headerCampaignSubtitle'),label);
   assert.equal(await p.innerText('#topAnnouncementBanner'),'إعلان المنطقة الأولى');
   assert.equal(await p.getAttribute('#topAnnouncementBanner a','href'),'https://example.org/announcement');
   assert.ok(await p.isVisible('#gateNationalId'));
   assert.equal(await p.locator('#loginForm').count(),0);
   console.log('PASS: saved regional notice, decoded QR screenshot, WhatsApp, registration and notice URL');
   await fill('gateNationalId','000000018');await click('#checkIdBtn');
   await p.waitForSelector('#regMaritalStatus:visible');
   assert.equal(await p.evaluate(()=>window.CitizenApp.state.managerId),regionId);
   console.log('PASS: mobile QR, Arabic region label and regional registration form');
   await p.goto('http://localhost:8001/?m=B');
   await p.waitForSelector('#topAnnouncementBanner p');
   assert.equal(await p.innerText('#topAnnouncementBanner'),'إعلان آخر');
   await p.goto('http://localhost:8001/?m=main');
   assert.equal(await p.isVisible('#topAnnouncementBanner'),false);
 }
 await p.goto('http://localhost:8001/?m=A');
 const check=await p.evaluate(async()=>{
   const app=window.CitizenApp;
   return [app.config.ACTIVE_MANAGER_ID,(await app.api.rpcVerifyCitizenUpdate('123456782','0590000000','1990-01-01')).verified];
 });
 assert.deepEqual(check,['A',true]);
 await p.setViewportSize({width:390,height:844});
 await fill('gateNationalId','000000018'); await click('#checkIdBtn');
 await click('#addDependentBtn');
 await p.fill('.dep-name','اختبار محلي');
 for(const [status,size] of [['متزوج/متزوجة','3'],['أعزب/عزباء','2']]){
   await p.selectOption('#regMaritalStatus',status);
   assert.equal(await p.inputValue('#regFamilySize'),size);
   assert.equal(await p.locator('.dep-name').count(),1);
   assert.equal(await p.inputValue('.dep-name'),'اختبار محلي');
 }
 await click('#dependentsContainer button');
 assert.equal(await p.inputValue('#regFamilySize'),'1');
 await p.selectOption('#regMaritalStatus','متزوج/متزوجة');
 assert.equal(await p.inputValue('#regFamilySize'),'2');
 await click('[data-action=back-to-step1]:visible');
 await fill('gateNationalId','123456782'); await click('#checkIdBtn');
 await fill('verifyPhoneInput','0590000001');
 for(const [field,value] of [['Day','01'],['Month','01'],['Year','1990']])
   await p.selectOption('#verifyDob'+field,value);
 await click('#confirmVerifyUpdateBtn');
 await p.waitForSelector('#verifyErrorMsg:visible');
 assert.match(await p.innerText('#verifyErrorMsg'),/غير مطابق/);
 await fill('verifyPhoneInput','0590000000');
 await click('#confirmVerifyUpdateBtn');
 await p.waitForSelector('#regMaritalStatus:visible');
 console.log('PASS: mobile family controls, wrong phone rejection and verified edit form');
 assert.deepEqual(errors,[]);
 console.log('PASS: local citizen page, region URL and verified RPC');
 }finally{await browser.close();await db.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});

