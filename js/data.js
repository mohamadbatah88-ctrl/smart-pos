/* البيانات التجريبية + الحسابات */
function demoState(){
  const s=emptyState();
  s.settings={...emptySettings(),store_name:'سوبر ماركت النخبة',address:'المنصورة - شارع الجمهورية',phone:'01000000000',demo:true};
  s.categories=['مشروبات','ألبان','بقالة','منظفات','حلويات وسناكس'].map((n,i)=>({id:'cat'+i,name:n}));
  // [الاسم, التصنيف, التكلفة, البيع, المخزون]
  s.products=[['مياه معدنية 1.5 لتر',0,5,7,120],['عصير مانجو 1 لتر',0,26,32,40],['شاي 250 جم',0,48,58,35],['قهوة 100 جم',0,42,55,4],
    ['لبن كامل الدسم 1 لتر',1,36,43,48],['زبادي',1,6,8,90],['جبنة بيضاء 500 جم',1,58,72,22],
    ['أرز 1 كجم',2,28,34,75],['سكر 1 كجم',2,29,35,3],['مكرونة 400 جم',2,11,15,110],['زيت 1 لتر',2,68,80,30],
    ['مسحوق غسيل 2.5 كجم',3,155,189,18],['سائل أطباق 750 مل',3,27,35,44],
    ['شيبسي عائلي',4,11,15,65],['شوكولاتة',4,13,18,80],['بسكويت',4,4,6,2]]
   .map((p,i)=>({id:'p'+i,name:p[0],categoryId:'cat'+p[1],cost:p[2]*100,price:p[3]*100,stock:p[4],low:5,barcode:String(6220000000001+i),tax_bp:null,active:true}));
  s.customers=[['أحمد محمود','01000000001',2000],['مطعم الأصدقاء','01000000002',5000],['منى السيد','01000000003',1000]]
   .map((c,i)=>({id:'cu'+i,name:c[0],phone:c[1],limit:c[2]*100}));
  let n=0;
  for(let back=29;back>=0;back--){
    const base=new Date(); base.setDate(base.getDate()-back); base.setHours(9,0,0,0);
    const at=m=>Math.min(base.getTime()+m*60000, Date.now()-(back?0:60000));
    const shiftId='sh'+back, opening=50000;
    s.shifts.push({id:shiftId,email:'cashier',name:'محمد (كاشير)',date:at(0),opening,status:'open'});
    const count=4+(back*7)%4;
    for(let k=0;k<count;k++,n++){
      const items=[0,1,2].slice(0,1+n%3).map(j=>{ const p=s.products[(n*5+j*7)%16]; const qty=1+(n+j)%3; return {pid:p.id,name:p.name,qty,price:p.price,cost:p.cost,discount:0,share:0,rate:0,tax:0,total:p.price*qty} });
      const total=sum(items,i=>i.total);
      const credit=n%17===0, method=credit?'credit':n%5===0?'card':'cash';
      s.sales.push({id:'s'+n,no:`INV-${String(1000+n)}`,date:at(30+k*95),shiftId,email:'cashier',cashier:'محمد (كاشير)',customerId:credit?'cu'+(n%3):'',included:true,
        subtotal:total,itemDiscount:0,invoiceDiscount:0,tax:0,total,items,method,tendered:method==='cash'?total:0});
    }
    if(back%9===4) s.expenses.push({id:'ex'+back,date:at(300),shiftId,from:'drawer',category:'درج',amount:7500,note:'أكياس ونظافة',email:'cashier'});
    if(back>0){
      const sh=s.shifts.at(-1), exp=expectedCash(shiftId,s);
      Object.assign(sh,{status:'closed',closedAt:at(720),expected:exp,actual:exp-(back%11===3?500:0)});
    }
  }
  const month=new Date(); month.setDate(Math.max(1,month.getDate()-12));
  s.expenses.push({id:'rent',date:month.getTime(),shiftId:'',from:'other',category:'فواتير',amount:65000,note:'كهرباء ومياه',email:'admin'});
  return s;
}

/* نقدية الدرج المتوقعة = البداية + مبيعات نقدية + تحصيل نقدي + إيداع − سحب − مرتجع نقدي − مصروف من الدرج */
function expectedCash(id,s=state){
  const sh=s.shifts.find(x=>x.id===id); if(!sh) return 0;
  const of=a=>a.filter(x=>x.shiftId===id);
  return sh.opening
    + sum(of(s.sales).filter(x=>x.method==='cash'),x=>x.total)
    + sum(of(s.custpay).filter(x=>x.method==='cash'),x=>x.amount)
    + sum(of(s.cash),x=>x.type==='in'?x.amount:-x.amount)
    - sum(of(s.refunds).filter(x=>x.method==='cash'),x=>x.total)
    - sum(of(s.expenses).filter(x=>x.from==='drawer'),x=>x.amount);
}
const balanceOf = id => sum(state.sales.filter(s=>s.customerId===id&&s.method==='credit'),s=>s.total)
  - sum(state.custpay.filter(p=>p.customerId===id),p=>p.amount)
  - sum(state.refunds.filter(r=>r.method==='credit'&&state.sales.find(s=>s.id===r.saleId)?.customerId===id),r=>r.total);
const myShift = () => state.shifts.find(s=>s.status==='open'&&s.email===user.email);
const refundedQty = (saleId,i) => sum(state.refunds.filter(r=>r.saleId===saleId).flatMap(r=>r.items).filter(x=>x.i===i),x=>x.qty);

/* تقرير الربح اليومي: الإيراد بدون ضريبة، والمرتجع التالف تظل تكلفته خسارة */
function report(from,to){
  const days={}, row=d=>days[d]||=({day:d,revenue:0,cogs:0,expenses:0}), top={};
  const inR=ts=>{const d=day(ts);return d>=from&&d<=to};
  state.sales.filter(s=>inR(s.date)).forEach(s=>s.items.forEach(i=>{
    const r=row(day(s.date)); r.revenue+=i.total-i.tax; r.cogs+=i.qty*i.cost;
    const t=top[i.pid]||=({name:i.name,qty:0,amount:0}); t.qty+=i.qty; t.amount+=i.total;
  }));
  state.refunds.filter(x=>inR(x.date)).forEach(x=>x.items.forEach(i=>{
    const r=row(day(x.date)); r.revenue-=i.amount-i.tax; if(i.restock) r.cogs-=i.qty*i.cost;
    const t=top[i.pid]; if(t){ t.qty-=i.qty; t.amount-=i.amount }
  }));
  state.expenses.filter(e=>inR(e.date)).forEach(e=>row(day(e.date)).expenses+=e.amount);
  const daily=Object.values(days).map(r=>({...r,net:r.revenue-r.cogs-r.expenses})).sort((a,b)=>b.day.localeCompare(a.day));
  const totals=Object.fromEntries(['revenue','cogs','expenses','net'].map(k=>[k,sum(daily,r=>r[k])]));
  return {daily,totals,top:Object.values(top).filter(t=>t.qty>0).sort((a,b)=>b.qty-a.qty).slice(0,8)};
}

/* نفس حسابات الفاتورة: خصم موزع بالتناسب + ضريبة شاملة أو مضافة */
function cartTotals(cart,invoiceDiscount){
  const {prices_include_tax:included,default_tax_bp:def}=state.settings;
  const subtotal=sum(cart,l=>l.p.price*l.qty), itemDiscount=sum(cart,l=>l.discount), after=subtotal-itemDiscount;
  const inv=Math.min(invoiceDiscount,after);
  let seen=0,given=0;
  const items=cart.map(l=>{
    const net=l.p.price*l.qty-l.discount; seen+=net;
    const upTo=after?Math.round(inv*seen/after):0, share=upTo-given; given=upTo;
    const base=net-share, rate=l.p.tax_bp??def;
    const tax=Math.round(base*rate/(included?10000+rate:10000));
    return {pid:l.p.id,name:l.p.name,qty:l.qty,price:l.p.price,cost:l.p.cost,discount:l.discount,share,rate,tax,total:included?base:base+tax};
  });
  return {items,included,subtotal,itemDiscount,invoiceDiscount:inv,tax:sum(items,i=>i.tax),total:sum(items,i=>i.total)};
}
