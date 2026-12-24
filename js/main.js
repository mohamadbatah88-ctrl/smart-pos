/* الدخول والأحداث والتشغيل */
async function hash(t){
  if(crypto.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('pos:'+t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  return btoa('pos:'+t);
}
let toastTimer, installEvent;
function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.add('hidden'),3200) }
function showLock(){
  closeModal(); $('#app').classList.add('hidden'); $('#lock').classList.remove('hidden'); $('#pass').value='';
  $('#email').classList.toggle('hidden',!cloudOn()); $('#email').required=cloudOn();
  $('#lockHint').textContent=cloudOn()?'سجّل الدخول بحسابك':store.get('pins')?'أدخل الرقم السري':'المدير: 1234 — الكاشير: 0000';
  if(cloudOn()) $('#pass').placeholder='كلمة المرور';
}
function unlock(){ $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden'); page='pos'; setSync(); render() }
const pins=async()=>JSON.parse(store.get('pins')||'null')||{admin:await hash('1234'),cashier:await hash('0000')};
$('#lockForm').onsubmit=async e=>{
  e.preventDefault();
  if(cloudOn()){
    if(!cloud) return toast('تعذر الاتصال بـ Firebase، تأكد من الإنترنت');
    try{ await cloud.auth.signInWithEmailAndPassword(cloud.au,$('#email').value,$('#pass').value) }
    catch(err){ toast('بيانات الدخول غير صحيحة أو لا يوجد اتصال') }
    return;
  }
  const p=await pins(), h=await hash(latin($('#pass').value));
  if(h===p.admin) user={email:'admin',name:'المدير',role:'admin'};
  else if(h===p.cashier) user={email:'cashier',name:'محمد (كاشير)',role:'cashier'};
  else return toast('الرقم السري غير صحيح');
  unlock();
};
function setTheme(t){ document.documentElement.dataset.theme=t; store.set('theme',t); $('#themeBtn').textContent=t==='dark'?'☀️':'🌙'; render() }
function loadLocal(){
  const raw=store.get('data');
  if(!raw){ state=demoState(); saveLocal(); return }
  try{ state=validate(JSON.parse(raw)) }catch(e){ store.set('corrupt',raw); state=emptyState(); toast('⚠️ البيانات تالفة، استورد آخر نسخة') }
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b||b.disabled) return;
  const {act,id}=b.dataset, line=sale.cart[id];
  ({
    go(){ page=id; query=''; closeModal(); render(); scrollTo(0,0) },
    more(){ $('#modalRoot').innerHTML=`<div class="overlay"><div class="modal">${PAGES.filter(p=>!p[3]||isAdmin()).slice(4).map(([p,i,l])=>`<button class="btn full-w" style="margin-bottom:8px" data-act="go" data-id="${p}">${i} ${l}</button>`).join('')}<button class="btn" data-act="close">إغلاق</button></div></div>` },
    close:closeModal,
    theme(){ setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark') },
    lock(){ if(cloudOn()) cloud?.auth.signOut(cloud.au); else { user=null; sale.cart=[]; showLock() } },
    cat(){ category=id; drawPos() }, add(){ addToCart(id); $('#scan').focus() },
    inc(){ addToCart(line.p.id) },
    dec(){ if(--line.qty<1) sale.cart.splice(id,1); else line.discount=Math.min(line.discount,line.p.price*line.qty); drawCart() },
    del(){ sale.cart.splice(id,1); drawCart() },
    pay, openShift:openShiftForm, closeShift(){ closeShiftForm(id) }, move:moveForm, expense:expenseForm,
    print(){ printReceipt(state.sales.find(s=>s.id===id)) }, refund(){ refundForm(id) },
    customer(){ customerForm(id) }, collect(){ collectForm(id) }, product(){ productForm(id) }, delProduct(){ delProduct(id) },
    category(){ categoryForm(id) }, staff:staffForm,
    delStaff(){ if(confirm('إيقاف هذا الموظف؟')){ save([['staff',id,null]]); render() } },
    company:companyForm, json:exportJSON, excel:exportExcel, import(){ $('#file').click() },
    wipe(){ if(confirm('سيتم مسح كل البيانات (تُنزّل نسخة احتياطية أولاً). متابعة؟')){ exportJSON(); replaceAll(emptyState()); toast('المتجر جاهز لبياناتك ✓') } },
    demo(){ if(confirm('استبدال البيانات الحالية بالتجريبية؟ (تُنزّل نسخة أولاً)')){ exportJSON(); replaceAll(demoState()) } },
    pins(){ modal('تغيير الأرقام السرية',[{name:'admin',label:'رقم المدير (4 أرقام أو أكثر)',type:'password'},{name:'cashier',label:'رقم الكاشير',type:'password'}],async v=>{
      need(/^\d{4,}$/.test(v.admin)&&/^\d{4,}$/.test(v.cashier),'4 أرقام على الأقل'); need(v.admin!==v.cashier,'لازم الرقمين مختلفين');
      store.set('pins',JSON.stringify({admin:await hash(v.admin),cashier:await hash(v.cashier)})); toast('تم التغيير ✓') }) },
    install(){ if(installEvent){ installEvent.prompt(); installEvent=null } else toast('من قائمة المتصفح اختر: إضافة إلى الشاشة الرئيسية') }
  })[act]?.();
});
document.addEventListener('input',e=>{
  const id=e.target.id;
  if(id==='search'){ query=e.target.value; render() }
  if(id==='scan') drawPos();
  if(id==='discount'||id==='tendered'){ sale[id]=e.target.value; drawTotals() }
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='method'){ sale.method=t.value; drawTotals() }
  if(t.id==='customer') sale.customer=t.value;
  if(t.dataset.disc!==undefined){ const l=sale.cart[t.dataset.disc]; l.discount=Math.max(0,Math.min(piasters(t.value)||0,l.p.price*l.qty)); drawCart() }
  if((t.id==='from'||t.id==='to')&&t.value){ range[t.id==='from'?0:1]=t.value; render() }
  if(t.id==='file'&&t.files[0]) importJSON(t.files[0]);
});
document.addEventListener('keydown',e=>{
  if(!user||page!=='pos'||!$('#scan')||$('#modalRoot').innerHTML) return;
  if(e.key==='F9'){ e.preventDefault(); pay() }
  else if(e.key==='Enter'&&e.target.id==='scan'){ e.preventDefault(); scanEnter() }
  else if(e.key.length===1&&!e.ctrlKey&&!['INPUT','SELECT','BUTTON'].includes(document.activeElement.tagName)) $('#scan').focus();
});
addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); installEvent=e });
addEventListener('online',()=>setSync()); addEventListener('offline',()=>setSync());
addEventListener('storage',e=>{ if(e.key==='pos.data'&&!cloudOn()){ loadLocal(); refresh() } });

if(!cloudOn()) loadLocal();
setTheme(store.get('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
showLock();
if(cloudOn()) initCloud().catch(fail);
if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('service-worker.js');
