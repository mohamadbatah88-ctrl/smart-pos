/* أدوات عامة + الحفظ المحلي + المزامنة السحابية */
const $ = s => document.querySelector(s);
const store = {
  get(k){ try{return localStorage.getItem('pos.'+k)}catch(e){return null} },
  set(k,v){ try{localStorage.setItem('pos.'+k,v);return true}catch(e){return false} }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// كل المبالغ محفوظة بالقرش (أعداد صحيحة) لمنع أخطاء الكسور
const latin = s => String(s ?? '').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).replace('٫','.').trim();
const piasters = s => Math.round(Number(latin(s)||0)*100);
const money = p => (Number(p||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const egp = p => `<bdi>${money(p)}</bdi> ج.م`;
const sum = (a,f) => a.reduce((t,x)=>t+Number(f(x)||0),0);
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const day = ts => { const d=new Date(ts); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` };
const when = ts => new Date(ts).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'short',timeStyle:'short'});

const COLS = ['categories','products','customers','staff','shifts','sales','refunds','expenses','cash','custpay'];
const emptySettings = () => ({id:'settings',store_name:'متجري',address:'',phone:'',tax_number:'',default_tax_bp:0,prices_include_tax:true,receipt_footer:'شكراً لزيارتكم',demo:false});
const emptyState = () => Object.assign(Object.fromEntries(COLS.map(c=>[c,[]])),{settings:emptySettings()});

let state = emptyState(), user = null;       // user = {email,name,role}
let cloud = null, unsubs = [];
const cloudOn = () => !!firebaseConfig.apiKey;
const isAdmin = () => user?.role === 'admin';

/* فحص أي نسخة احتياطية قبل قبولها */
function validate(d){
  if(!d || !COLS.every(c=>Array.isArray(d[c]))) throw Error('ملف غير صالح');
  for(const c of COLS) for(const x of d[c]) if(!x || typeof x.id!=='string' || !x.id || x.id.includes('/')) throw Error('سجل بدون معرف صحيح');
  for(const s of d.sales) if(!Array.isArray(s.items) || !Number.isInteger(s.total) || !Number.isFinite(s.date)) throw Error('فاتورة غير صحيحة');
  d.settings = Object.assign(emptySettings(), d.settings);
  return d;
}
const saveLocal = () => { if(!cloudOn() && !store.set('data',JSON.stringify(state))) toast('⚠️ تعذر الحفظ، صدّر نسخة احتياطية') };

/* ===== الكتابة: كل عملية = قائمة تغييرات تتنفذ معاً =====
   ['col', id, data] حفظ  |  ['col', id, null] حذف  |  ['products', id, {inc:n}] تعديل مخزون */
function save(ops){
  for(const [c,id,v] of ops){
    if(c==='meta'){ state.settings=v; continue }
    const i=state[c].findIndex(x=>x.id===id);
    if(v===null){ if(i>=0) state[c].splice(i,1) }
    else if('inc' in v){ if(i>=0) state[c][i]={...state[c][i],stock:state[c][i].stock+v.inc} }
    else if(i<0) state[c].push(v); else state[c][i]=v;
  }
  saveLocal();
  if(cloud?.user){
    const {fs,db}=cloud;
    for(let n=0;n<ops.length;n+=400){
      const b=fs.writeBatch(db);
      ops.slice(n,n+400).forEach(([c,id,v])=>{
        const r=fs.doc(db,'store','main',c,id);
        if(v===null) b.delete(r); else if('inc' in v) b.update(r,{stock:fs.increment(v.inc)}); else b.set(r,v);
      });
      b.commit().catch(fail);
    }
  }
}
function replaceAll(next){
  const ops=[];
  for(const c of COLS){
    if(c==='staff') continue; // لا نحذف حسابات العاملين
    const keep=new Set(next[c].map(x=>x.id));
    state[c].forEach(x=>{ if(!keep.has(x.id)) ops.push([c,x.id,null]) });
    next[c].forEach(x=>ops.push([c,x.id,x]));
  }
  ops.push(['meta','settings',next.settings]);
  save(ops); render();
}

const fail = e => { console.error(e); toast(e.code==='permission-denied' ? '⛔ العملية مرفوضة من قواعد الحماية' : '⚠️ خطأ في المزامنة: '+(e.code||e.message)) };
function setSync(m){
  $('#sync').textContent = !cloudOn() ? '💾 محفوظ على الجهاز' : !navigator.onLine ? '📴 بدون نت' : m?.hasPendingWrites ? '⏳ جاري الرفع' : '☁️ متزامن';
}

async function initCloud(){
  const base=`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-`;
  const [app,auth,fs]=await Promise.all(['app','auth','firestore'].map(m=>import(base+m+'.js')));
  const a=app.initializeApp(firebaseConfig);
  const db=fs.initializeFirestore(a,{localCache:fs.persistentLocalCache({tabManager:fs.persistentMultipleTabManager()})});
  cloud={auth,fs,db,au:auth.getAuth(a),user:null};
  auth.onAuthStateChanged(cloud.au, async u=>{
    unsubs.forEach(f=>f()); unsubs=[]; state=emptyState();
    if(!u){ cloud.user=null; user=null; showLock(); return }
    try{ await startSync(u); unlock() }
    catch(e){ fail(e); auth.signOut(cloud.au) }
  });
}
async function startSync(u){
  const {fs,db}=cloud, email=u.email.toLowerCase(), admin=email===ADMIN_EMAIL.toLowerCase();
  let name='المدير';
  if(!admin){
    const me=await fs.getDoc(fs.doc(db,'store','main','staff',email)).catch(()=>null);
    if(!me?.exists()) throw {message:'هذا الحساب غير مضاف كموظف'};
    name=me.data().name;
  }
  cloud.user=u.uid; user={email,name,role:admin?'admin':'cashier'};
  const meta=fs.doc(db,'store','main','meta','settings');
  if(admin){
    // أول تشغيل: نعرض رفع البيانات التجريبية (فقط عند التأكد من السيرفر أن السحابة فارغة)
    const snap=await fs.getDocFromServer(meta).catch(()=>null);
    if(snap && !snap.exists()){
      const seed=confirm('قاعدة البيانات فارغة. هل تريد إضافة بيانات تجريبية؟\n(إلغاء = البدء بمتجر فارغ)') ? demoState() : emptyState();
      replaceAll(seed);
    }
  }
  COLS.forEach(c=>unsubs.push(fs.onSnapshot(fs.collection(db,'store','main',c),{includeMetadataChanges:true},q=>{
    state[c]=q.docs.map(d=>d.data()); setSync(q.metadata); refresh();
  },fail)));
  unsubs.push(fs.onSnapshot(meta,d=>{ if(d.exists()){ state.settings=d.data(); refresh() } },fail));
}
