/* العمليات: البيع، المرتجع، الورديات، المنتجات... */
function modal(title,fields,onSave){
  const html=fields.map(f=>{
    const v=f.value??'';
    if(f.type==='select') return `<label>${esc(f.label)}<select name="${f.name}">${f.options.map(([k,l])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
    if(f.type==='checkbox') return `<label class="check"><input type="checkbox" name="${f.name}" ${v?'checked':''}>${esc(f.label)}</label>`;
    return `<label>${esc(f.label)}<input name="${f.name}" type="${f.type||'text'}" value="${esc(v)}" ${f.optional?'':'required'} autocomplete="off"></label>`;
  }).join('');
  $('#modalRoot').innerHTML=`<div class="overlay"><form class="modal"><h3 style="margin-bottom:14px">${esc(title)}</h3><div class="form">${html}</div><div class="acts" style="margin-top:18px"><button class="btn gold">حفظ</button><button type="button" class="btn" data-act="close">إلغاء</button></div></form></div>`;
  $('#modalRoot form').onsubmit=async e=>{
    e.preventDefault();
    const v={};
    for(const f of fields){ const el=e.target.elements[f.name]; v[f.name]=f.type==='checkbox'?el.checked:el.value.trim() }
    try{ if(await onSave(v)===false) return; closeModal(); render() }catch(err){ toast(err.message) }
  };
}
const closeModal=()=>$('#modalRoot').innerHTML='';
const need=(cond,msg)=>{ if(!cond) throw Error(msg) };
const amountOf=(s,min=1)=>{ const n=piasters(s); need(latin(s)!==''&&Number.isInteger(n)&&n>=min,'المبلغ غير صحيح'); return n };
const intOf=s=>{ const n=Number(latin(s)); need(Number.isInteger(n)&&n>=0,'العدد غير صحيح'); return n };

function addToCart(id){
  const p=state.products.find(x=>x.id===id&&x.active); if(!p) return;
  const line=sale.cart.find(l=>l.p.id===id);
  if((line?.qty||0)>=p.stock) return toast('لا يوجد رصيد كافٍ من '+p.name);
  if(line) line.qty++; else sale.cart.push({p,qty:1,discount:0});
  drawCart();
}
function scanEnter(){
  const code=latin($('#scan').value).toLowerCase(); if(!code) return;
  const active=state.products.filter(p=>p.active);
  let hit=active.find(p=>p.barcode.toLowerCase()===code);
  if(!hit){ const m=active.filter(p=>p.name.toLowerCase().includes(code)); if(m.length===1) hit=m[0]; else if(!m.length) return toast('لا يوجد منتج بهذا الكود') }
  if(hit){ $('#scan').value=''; drawPos(); addToCart(hit.id) }
}
function pay(){
  const shift=myShift(); if(!shift||!sale.cart.length) return;
  const t=cartTotals(sale.cart,Math.max(0,piasters(sale.discount)||0));
  for(const l of sale.cart) if(l.qty>l.p.stock) return toast(`الكمية غير متاحة من ${l.p.name} (المتاح ${l.p.stock})`);
  const customerId=sale.customer;
  if(sale.method==='credit'){
    const c=state.customers.find(x=>x.id===customerId);
    if(!c) return toast('اختر العميل للبيع الآجل');
    if(balanceOf(c.id)+t.total>c.limit) return toast('تجاوز حد الآجل للعميل');
  }
  const tendered=sale.method==='cash'?(piasters(sale.tendered)||t.total):0;
  if(sale.method==='cash'&&tendered<t.total) return toast('المبلغ المستلم أقل من المطلوب');
  if(state.sales.some(s=>s.id===sale.id)) return;
  const now=new Date(), p2=n=>String(n).padStart(2,'0');
  const no=`INV-${String(now.getFullYear()).slice(2)}${p2(now.getMonth()+1)}${p2(now.getDate())}${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}${p2(Math.random()*100|0)}`;
  const doc={id:sale.id,no,date:now.getTime(),shiftId:shift.id,email:user.email,cashier:user.name,customerId,method:sale.method,tendered,...t};
  Object.assign(sale,{cart:[],discount:'',tendered:'',method:'cash',customer:'',id:uid()});
  save([['sales',doc.id,doc],...doc.items.map(i=>['products',i.pid,{inc:-i.qty}])]);
  render(); toast('تم حفظ الفاتورة ✓'); printReceipt(doc);
}

function refundForm(id){
  const s=state.sales.find(x=>x.id===id);
  const open=state.shifts.filter(x=>x.status==='open');
  if(!open.length) return toast('افتح وردية أولاً ليخرج منها المبلغ');
  const left=s.items.map((i,n)=>({i,n,max:i.qty-refundedQty(s.id,n)})).filter(x=>x.max>0);
  modal('مرتجع '+s.no,[
    ...left.flatMap(x=>[{name:'q'+x.n,label:`${x.i.name} — الكمية (الحد ${x.max})`,value:'0'},{name:'s'+x.n,label:'سليم ويرجع للمخزون',type:'checkbox',value:true}]),
    {name:'method',label:'رد المبلغ',type:'select',value:s.method,options:Object.entries(METHOD)},
    {name:'shiftId',label:'الوردية',type:'select',value:myShift()?.id,options:open.map(o=>[o.id,o.name])},
    {name:'reason',label:'السبب'}],v=>{
    const items=left.map(x=>{
      const q=intOf(v['q'+x.n]||0); need(q<=x.max,'الكمية أكبر من المتاح للإرجاع'); if(!q) return null;
      const done=refundedQty(s.id,x.n), prev=state.refunds.filter(r=>r.saleId===s.id).flatMap(r=>r.items).filter(r=>r.i===x.n);
      const part=val=>Math.round(val*(done+q)/x.i.qty); // إرجاع كل الكمية = نفس المدفوع بالظبط
      return {i:x.n,pid:x.i.pid,qty:q,amount:part(x.i.total)-sum(prev,r=>r.amount),tax:part(x.i.tax)-sum(prev,r=>r.tax),cost:x.i.cost,restock:v['s'+x.n]};
    }).filter(Boolean);
    need(items.length,'حدد الأصناف المرتجعة');
    const total=sum(items,i=>i.amount);
    if(v.method==='credit') need(s.method==='credit','الفاتورة ليست آجلة');
    else if(s.method==='credit') need(false,'الفاتورة آجلة، اختر الرد "آجل" للخصم من حساب العميل');
    const doc={id:uid(),date:Date.now(),saleId:s.id,shiftId:v.shiftId,method:v.method,total,reason:v.reason,email:user.email,items};
    save([['refunds',doc.id,doc],...items.filter(i=>i.restock&&state.products.some(p=>p.id===i.pid)).map(i=>['products',i.pid,{inc:i.qty}])]);
    toast('تم المرتجع ✓');
  });
}

const openShiftForm=()=>modal('فتح وردية',[{name:'cash',label:'رصيد بداية الدرج (ج.م)',value:'0'}],v=>{
  need(!myShift(),'لديك وردية مفتوحة');
  const d={id:uid(),email:user.email,name:user.name,date:Date.now(),opening:amountOf(v.cash,0),status:'open'}; save([['shifts',d.id,d]]);
});
const closeShiftForm=id=>modal('إغلاق الوردية',[{name:'cash',label:'النقدية الفعلية في الدرج (ج.م)'}],v=>{
  const sh=state.shifts.find(s=>s.id===id); need(sh?.status==='open','الوردية مغلقة');
  const actual=amountOf(v.cash,0), expected=expectedCash(id);
  save([['shifts',id,{...sh,status:'closed',closedAt:Date.now(),actual,expected}]]);
  toast(`تم الإغلاق — الفرق ${money(actual-expected)} ج.م`);
});
const moveForm=()=>modal('حركة على الدرج',[{name:'type',label:'النوع',type:'select',options:[['expense','مصروف'],['in','إيداع'],['out','سحب']]},{name:'amount',label:'المبلغ (ج.م)'},{name:'note',label:'البيان'}],v=>{
  const sh=myShift(); need(sh,'افتح وردية أولاً'); const amount=amountOf(v.amount);
  need(v.type==='in'||amount<=expectedCash(sh.id),'المبلغ أكبر من نقدية الدرج');
  const base={id:uid(),date:Date.now(),shiftId:sh.id,amount,note:v.note,email:user.email};
  save([v.type==='expense'?['expenses',base.id,{...base,from:'drawer',category:'درج'}]:['cash',base.id,{...base,type:v.type}]]);
});
const expenseForm=()=>modal('مصروف خارج الدرج',[{name:'category',label:'البند (إيجار، رواتب...)'},{name:'amount',label:'المبلغ (ج.م)'},{name:'note',label:'ملاحظة',optional:true}],v=>{
  const d={id:uid(),date:Date.now(),shiftId:'',from:'other',category:v.category,amount:amountOf(v.amount),note:v.note,email:user.email}; save([['expenses',d.id,d]]);
});
function collectForm(id){
  const due=balanceOf(id);
  modal('تحصيل من العميل',[{name:'amount',label:`المبلغ (المديونية ${money(due)})`,value:due/100},{name:'method',label:'الطريقة',type:'select',options:[['cash','نقدي'],['card','فيزا']]}],v=>{
    const sh=myShift(); need(sh,'افتح وردية أولاً'); const amount=amountOf(v.amount); need(amount<=balanceOf(id),'المبلغ أكبر من المديونية');
    const d={id:uid(),date:Date.now(),customerId:id,method:v.method,amount,shiftId:sh.id,email:user.email}; save([['custpay',d.id,d]]);
  });
}
function customerForm(id){
  const c=state.customers.find(x=>x.id===id)||{};
  modal(c.id?'تعديل عميل':'عميل جديد',[{name:'name',label:'الاسم',value:c.name},{name:'phone',label:'الهاتف',value:c.phone,optional:true},{name:'limit',label:'حد الآجل (ج.م)',value:(c.limit||0)/100}],v=>{
    const d={id:c.id||uid(),name:v.name,phone:v.phone,limit:amountOf(v.limit,0)}; save([['customers',d.id,d]]);
  });
}
function categoryForm(id){
  const c=state.categories.find(x=>x.id===id)||{};
  modal(c.id?'تعديل تصنيف':'تصنيف جديد',[{name:'name',label:'الاسم',value:c.name}],v=>{ const d={id:c.id||uid(),name:v.name}; save([['categories',d.id,d]]) });
}
function productForm(id){
  const p=state.products.find(x=>x.id===id);
  modal(p?'تعديل منتج':'منتج جديد',[
    {name:'name',label:'اسم المنتج',value:p?.name},{name:'categoryId',label:'التصنيف',type:'select',value:p?.categoryId,options:[['','بدون'],...state.categories.map(c=>[c.id,c.name])]},
    {name:'barcode',label:'الباركود',value:p?.barcode,optional:true},{name:'cost',label:'سعر التكلفة (ج.م)',value:p?p.cost/100:''},{name:'price',label:'سعر البيع (ج.م)',value:p?p.price/100:''},
    {name:'stock',label:'الكمية في المخزون',value:p?.stock??0},{name:'low',label:'حد التنبيه',value:p?.low??5},
    {name:'tax',label:'ضريبة خاصة % (فارغ = العامة)',value:p?.tax_bp==null?'':p.tax_bp/100,optional:true},{name:'active',label:'متاح للبيع',type:'checkbox',value:p?p.active:true}],v=>{
    const barcode=latin(v.barcode);
    need(!barcode||!state.products.some(x=>x.id!==p?.id&&x.barcode===barcode),'الباركود مستخدم لمنتج آخر');
    const d={id:p?.id||uid(),name:v.name,categoryId:v.categoryId,barcode,cost:amountOf(v.cost,0),price:amountOf(v.price,0),stock:intOf(v.stock),low:intOf(v.low),
      tax_bp:latin(v.tax)===''?null:Math.round(Number(latin(v.tax))*100),active:v.active};
    save([['products',d.id,d]]);
  });
}
function delProduct(id){
  if(!confirm('حذف المنتج؟ المنتج الذي له مبيعات يتم إيقافه فقط.')) return;
  const used=state.sales.some(s=>s.items.some(i=>i.pid===id));
  save([['products',id,used?{...state.products.find(p=>p.id===id),active:false}:null]]); render();
  toast(used?'تم إيقاف المنتج':'تم الحذف');
}
const staffForm=()=>modal('كاشير جديد',[{name:'name',label:'الاسم'},{name:'email',label:'الإيميل (نفس المضاف في Firebase)',type:'email'}],v=>{
  const id=v.email.toLowerCase(); need(!id.includes('/'),'إيميل غير صحيح'); save([['staff',id,{id,name:v.name}]]);
});
const companyForm=()=>{ const s=state.settings; modal('بيانات المتجر',[
  {name:'store_name',label:'اسم المتجر',value:s.store_name},{name:'address',label:'العنوان',value:s.address,optional:true},{name:'phone',label:'الهاتف',value:s.phone,optional:true},
  {name:'tax_number',label:'الرقم الضريبي',value:s.tax_number,optional:true},{name:'tax',label:'نسبة الضريبة %',value:s.default_tax_bp/100},
  {name:'prices_include_tax',label:'الأسعار شاملة الضريبة',type:'checkbox',value:s.prices_include_tax},{name:'receipt_footer',label:'رسالة أسفل الإيصال',value:s.receipt_footer,optional:true}],v=>{
  const {tax,...rest}=v, bp=Math.round(Number(latin(tax))*100); need(bp>=0&&bp<=10000,'نسبة غير صحيحة');
  save([['meta','settings',{...s,...rest,default_tax_bp:bp}]]);
})};

/* ===== الإيصال الحراري مع باركود Code 39 ===== */
const CODE39={0:'nnnwwnwnn',1:'wnnwnnnnw',2:'nnwwnnnnw',3:'wnwwnnnnn',4:'nnnwwnnnw',5:'wnnwwnnnn',6:'nnwwwnnnn',7:'nnnwnnwnw',8:'wnnwnnwnn',9:'nnwwnnwnn',I:'nnwnnwnnw',N:'nnnnwnnww',V:'nwwnnnnnw','-':'nwnnnnwnw','*':'nwnnwnwnn'};
function barcodeSvg(value){
  let x=10,bars='';
  for(const ch of `*${value}*`){
    const pat=CODE39[ch]; if(!pat) return '';
    [...pat].forEach((w,i)=>{ const wd=w==='w'?3:1; if(i%2===0) bars+=`<rect x="${x}" width="${wd}" height="40"/>`; x+=wd }); x+=1;
  }
  return `<svg viewBox="0 0 ${x+10} 40" preserveAspectRatio="none">${bars}</svg>`;
}
function printReceipt(s){
  const c=state.settings, line=(l,v,cls='')=>`<div class="sum ${cls}"><span>${l}</span><span>${v}</span></div>`;
  const disc=s.itemDiscount+s.invoiceDiscount, cust=state.customers.find(x=>x.id===s.customerId);
  $('#receipt').innerHTML=`<h1>${esc(c.store_name)}</h1>${[c.address,c.phone,c.tax_number&&'الرقم الضريبي: '+c.tax_number].filter(Boolean).map(t=>`<p>${esc(t)}</p>`).join('')}
   <p>فاتورة: <bdi>${esc(s.no)}</bdi></p><p>${when(s.date)}</p><p>الكاشير: ${esc(s.cashier)}</p>${cust?`<p>العميل: ${esc(cust.name)}</p>`:''}
   <table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>القيمة</th></tr></thead><tbody>${s.items.map(i=>`<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(i.price*i.qty)}</td></tr>`).join('')}</tbody></table>
   ${line('الإجمالي الفرعي',money(s.subtotal))}${disc?line('الخصم',money(disc)):''}${s.tax?line(s.included?'منها ضريبة':'الضريبة',money(s.tax)):''}
   ${line('المطلوب',money(s.total)+' ج.م','total')}${line(METHOD[s.method],money(s.tendered||s.total))}${s.tendered>s.total?line('الباقي',money(s.tendered-s.total)):''}
   ${barcodeSvg(s.no)}<p>${esc(c.receipt_footer)}</p>`;
  window.print();
}

/* ===== النسخ الاحتياطي ===== */
function download(name,blob){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000) }
const exportJSON=()=>download(`pos-backup-${day(Date.now())}.json`,new Blob([JSON.stringify(state)],{type:'application/json'}));
function exportExcel(){
  if(!window.XLSX) return toast('يحتاج اتصالاً بالإنترنت أول مرة');
  const wb=XLSX.utils.book_new(); wb.Workbook={Views:[{RTL:true}]};
  const add=(n,r)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(r),n);
  add('المبيعات',state.sales.map(s=>({'رقم':s.no,'التاريخ':when(s.date),'الكاشير':s.cashier,'الدفع':METHOD[s.method],'الإجمالي':s.total/100})));
  add('المنتجات',state.products.map(p=>({'الاسم':p.name,'الباركود':p.barcode,'التكلفة':p.cost/100,'البيع':p.price/100,'المخزون':p.stock})));
  add('العملاء',state.customers.map(c=>({'الاسم':c.name,'الهاتف':c.phone,'المديونية':balanceOf(c.id)/100})));
  add('المصروفات',state.expenses.map(e=>({'التاريخ':when(e.date),'البند':e.category,'المبلغ':e.amount/100,'ملاحظة':e.note})));
  XLSX.writeFile(wb,`pos-${day(Date.now())}.xlsx`);
}
async function importJSON(file){
  try{ const d=validate(JSON.parse(await file.text())); if(!confirm('سيتم استبدال كل البيانات. متأكد؟')) return; exportJSON(); replaceAll(d); toast('تم الاستيراد ✓') }
  catch(e){ toast('تعذر الاستيراد: '+e.message) }
}
