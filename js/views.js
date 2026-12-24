/* الصفحات */
const PAGES = [['pos','🛒','البيع'],['invoices','🧾','الفواتير'],['shift','💵','الوردية'],['customers','👥','العملاء'],
  ['products','📦','المنتجات',1],['reports','📊','التقارير',1],['users','👤','الموظفين',1],['settings','⚙️','الإعدادات']];
const METHOD = {cash:'نقدي',card:'فيزا',credit:'آجل'};
let page='pos', query='', category='', charts=[], range=null;
const sale = {cart:[],discount:'',method:'cash',customer:'',tendered:'',id:uid()};

const table=(heads,rows)=> rows.length ? `<div class="wrap"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="empty">لا توجد بيانات بعد</div>';
const btn=(act,id,label,cls='')=>`<button class="btn sm ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const kpi=(label,val,color,note='')=>`<div class="card kpi" style="--c:var(--${color})"><span>${label}</span><strong>${val}</strong><small>${note}</small></div>`;
const match=t=>!query||t.toLowerCase().includes(latin(query).toLowerCase());
const searchBox=ph=>`<input class="search" id="search" placeholder="${ph}" value="${esc(query)}">`;
const newest=a=>[...a].sort((x,y)=>y.date-x.date);

const views = {
 pos(){
  if(!myShift()) return `<div class="card empty"><h3 style="justify-content:center">لا توجد وردية مفتوحة</h3><p>افتح وردية لبدء البيع</p><br><button class="btn gold" data-act="openShift">فتح وردية</button></div>`;
  return `<div class="sell"><div class="card">
    <input class="search" id="scan" placeholder="📷 امسح الباركود أو ابحث بالاسم ثم Enter" autocomplete="off">
    <div class="chips" id="chips"></div><div class="products" id="products"></div></div>
   <div class="card"><h3>الفاتورة</h3><div id="cart" class="wrap cart"></div><div id="totals"></div>
    <div class="form">
     <label>خصم على الفاتورة<input id="discount" inputmode="decimal" value="${esc(sale.discount)}"></label>
     <label>طريقة الدفع<select id="method">${Object.entries(METHOD).map(([k,v])=>`<option value="${k}" ${sale.method===k?'selected':''}>${v}</option>`).join('')}</select></label>
     <label>العميل<select id="customer"></select></label>
     <label>المبلغ المستلم<input id="tendered" inputmode="decimal" value="${esc(sale.tendered)}"></label>
     <button class="btn gold full" data-act="pay" id="payBtn">إتمام البيع وطباعة (F9)</button>
    </div></div></div>`;
 },
 invoices(){
  const list=newest(state.sales).filter(s=>(isAdmin()||s.email===user.email)&&match(s.no+' '+s.cashier)).slice(0,100);
  return `<div class="tools" style="margin-bottom:14px">${searchBox('🔍 رقم الفاتورة أو الكاشير')}</div><div class="card">${table(['رقم','التاريخ','الكاشير','الدفع','الإجمالي',''],
   list.map(s=>{const back=sum(state.refunds.filter(r=>r.saleId===s.id),r=>r.total);return `<tr><td><bdi>${esc(s.no)}</bdi></td><td>${when(s.date)}</td><td>${esc(s.cashier)}</td><td><span class="tag">${METHOD[s.method]}</span>${back?' <span class="tag low">مرتجع</span>':''}</td><td><b>${egp(s.total)}</b></td>
   <td>${btn('print',s.id,'طباعة')} ${isAdmin()&&s.items.some((i,n)=>refundedQty(s.id,n)<i.qty)?btn('refund',s.id,'مرتجع','danger'):''}</td></tr>`}))}</div>`;
 },
 shift(){
  const sh=myShift();
  const mine=newest(state.shifts).filter(s=>isAdmin()||s.email===user.email).slice(0,40);
  return (sh?`<div class="kpis">${kpi('رصيد البداية',egp(sh.opening),'ink',when(sh.date))}${kpi('مبيعات الوردية',egp(sum(state.sales.filter(s=>s.shiftId===sh.id),s=>s.total)),'gold2')}${kpi('المفروض في الدرج',egp(expectedCash(sh.id)),'green')}</div>
   <div class="tools" style="margin-bottom:14px"><button class="btn" data-act="move">مصروف / إيداع / سحب</button><button class="btn gold" data-act="closeShift" data-id="${esc(sh.id)}">إغلاق الوردية</button></div>`
   :`<div class="tools" style="margin-bottom:14px"><button class="btn gold" data-act="openShift">فتح وردية</button></div>`)+
   `<div class="card"><h3>سجل الورديات</h3>${table(['المستخدم','الفتح','المتوقع','الفعلي','الفرق',''],mine.map(s=>{const open=s.status==='open',diff=open?0:s.actual-s.expected;return `<tr><td>${esc(s.name)}</td><td>${when(s.date)}</td><td>${egp(open?expectedCash(s.id):s.expected)}</td><td>${open?'—':egp(s.actual)}</td><td class="${diff<0?'neg':''}">${open?'<span class="tag">مفتوحة</span>':egp(diff)}</td><td>${open&&isAdmin()?btn('closeShift',s.id,'إغلاق'):''}</td></tr>`}))}</div>`;
 },
 customers(){
  return `<div class="tools" style="margin-bottom:14px">${searchBox('🔍 اسم أو هاتف')}${isAdmin()?'<button class="btn gold" data-act="customer">+ عميل</button>':''}</div>
  <div class="card">${table(['الاسم','الهاتف','المديونية','حد الآجل',''],state.customers.filter(c=>match(c.name+' '+c.phone)).map(c=>{const b=balanceOf(c.id);return `<tr><td><b>${esc(c.name)}</b></td><td dir="ltr">${esc(c.phone)}</td><td class="${b>0?'neg':''}">${egp(b)}</td><td>${egp(c.limit)}</td>
  <td>${b>0?btn('collect',c.id,'تحصيل','gold'):''} ${isAdmin()?btn('customer',c.id,'تعديل'):''}</td></tr>`}))}</div>`;
 },
 products(){
  const list=state.products.filter(p=>match(p.name+' '+p.barcode));
  return `<div class="tools" style="margin-bottom:14px">${searchBox('🔍 اسم أو باركود')}<button class="btn gold" data-act="product">+ منتج</button><button class="btn" data-act="category">+ تصنيف</button></div>
  <div class="card" style="margin-bottom:16px"><h3>التصنيفات</h3><div class="chips">${state.categories.map(c=>btn('category',c.id,esc(c.name)+' ✏️')).join('')}</div></div>
  <div class="card"><h3>المنتجات <span class="tag">${list.length}</span></h3>${table(['المنتج','الباركود','التكلفة','البيع','المخزون',''],list.map(p=>`<tr style="${p.active?'':'opacity:.5'}"><td><b>${esc(p.name)}</b></td><td><bdi>${esc(p.barcode)}</bdi></td><td>${egp(p.cost)}</td><td>${egp(p.price)}</td><td class="${p.stock<=p.low?'low':''}">${p.stock}</td><td>${btn('product',p.id,'تعديل')} ${btn('delProduct',p.id,'حذف','danger')}</td></tr>`))}</div>`;
 },
 reports(){
  const d=new Date(); range||=[day(new Date(d.getFullYear(),d.getMonth(),d.getDate()-29)),day(d)];
  const r=report(...range), today=report(day(d),day(d)).totals;
  const low=state.products.filter(p=>p.active&&p.stock<=p.low);
  return `<div class="tools" style="margin-bottom:14px">من <input type="date" class="search" id="from" value="${range[0]}"> إلى <input type="date" class="search" id="to" value="${range[1]}"><button class="btn" data-act="expense">+ مصروف</button></div>
  <div class="kpis">${kpi('مبيعات اليوم',egp(today.revenue),'gold2')}${kpi('مبيعات الفترة',egp(r.totals.revenue),'ink','بدون ضريبة')}${kpi('مصروفات الفترة',egp(r.totals.expenses),'red')}${kpi('صافي ربح الفترة',egp(r.totals.net),r.totals.net<0?'red':'green')}</div>
  <div class="grid2"><div class="card"><h3>المبيعات وصافي الربح</h3><div class="chart"><canvas id="c1"></canvas></div></div><div class="card"><h3>الأكثر مبيعاً</h3><div class="chart"><canvas id="c2"></canvas></div></div></div>
  <div class="grid2"><div class="card"><h3>يومياً</h3>${table(['اليوم','المبيعات','التكلفة','المصروفات','الصافي'],r.daily.map(x=>`<tr><td>${x.day}</td><td>${egp(x.revenue)}</td><td>${egp(x.cogs)}</td><td>${egp(x.expenses)}</td><td class="${x.net<0?'neg':'pos'}">${egp(x.net)}</td></tr>`))}</div>
  <div class="card"><h3>⚠️ نواقص المخزون</h3>${low.map(p=>`<div class="row"><span>${esc(p.name)}</span><span class="low">${p.stock}</span></div>`).join('')||'<div class="empty">المخزون تمام 👌</div>'}</div></div>`;
 },
 users(){
  const note=cloudOn()?'أنشئ الحساب أولاً في Firebase ← Authentication ← Add user، ثم أضف نفس الإيميل هنا.':'في الوضع المحلي: رقم المدير ورقم الكاشير يتغيروا من الإعدادات. إضافة الموظفين تعمل بعد ربط Firebase.';
  return `<div class="card"><h3>الموظفين ${cloudOn()?'<button class="btn gold" data-act="staff">+ كاشير</button>':''}</h3><p style="color:var(--muted);margin-bottom:12px">${note}</p>
  ${table(['الاسم','الإيميل',''],state.staff.map(s=>`<tr><td>${esc(s.name)}</td><td><bdi>${esc(s.id)}</bdi></td><td>${btn('delStaff',s.id,'إيقاف','danger')}</td></tr>`))}</div>`;
 },
 settings(){
  return `<div class="cards">
  ${isAdmin()?`<div class="card"><h3>بيانات المتجر</h3><p>${esc(state.settings.store_name)}</p><div class="acts"><button class="btn" data-act="company">تعديل البيانات والضريبة</button></div></div>
  <div class="card"><h3>النسخ الاحتياطي</h3><div class="acts"><button class="btn gold" data-act="json">تصدير JSON</button><button class="btn" data-act="excel">تصدير Excel</button><button class="btn" data-act="import">استيراد</button></div><input type="file" id="file" accept=".json" class="hidden"></div>
  <div class="card"><h3>إدارة البيانات</h3><div class="acts"><button class="btn danger" data-act="wipe">مسح البيانات التجريبية والبدء من جديد</button><button class="btn" data-act="demo">استرجاع البيانات التجريبية</button></div></div>`:''}
  <div class="card"><h3>التطبيق</h3><div class="acts"><button class="btn" data-act="install">📲 تثبيت التطبيق</button>${!cloudOn()&&isAdmin()?'<button class="btn" data-act="pins">تغيير الأرقام السرية</button>':''}</div></div></div>`;
 }
};

/* تحديث شاشة البيع بدون مسح ما يكتبه الكاشير */
function drawPos(){
  if(!$('#scan')) return;
  const q=latin($('#scan').value).toLowerCase();
  $('#chips').innerHTML=[{id:'',name:'الكل'},...state.categories].map(c=>btn('cat',c.id,esc(c.name),category===c.id?'gold':'')).join('');
  $('#products').innerHTML=state.products.filter(p=>p.active&&(!category||p.categoryId===category)&&(!q||(p.name+' '+p.barcode).toLowerCase().includes(q)))
    .map(p=>`<button class="prod" data-act="add" data-id="${esc(p.id)}" ${p.stock>0?'':'disabled'}><b>${esc(p.name)}</b><span>${egp(p.price)}</span><small class="${p.stock<=p.low?'low':''}">المتاح: ${p.stock}</small></button>`).join('')||'<div class="empty">لا توجد نتائج</div>';
  $('#customer').innerHTML='<option value="">بدون</option>'+state.customers.map(c=>`<option value="${esc(c.id)}" ${sale.customer===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
  drawCart();
}
function drawCart(){
  // نحدّث أسعار السلة من أحدث بيانات المنتجات
  sale.cart=sale.cart.filter(l=>{ const p=state.products.find(x=>x.id===l.p.id&&x.active); if(p) l.p=p; return p });
  $('#cart').innerHTML=sale.cart.length?table(['الصنف','الكمية','خصم','القيمة',''],sale.cart.map((l,i)=>`<tr><td style="white-space:normal">${esc(l.p.name)}</td><td><span class="qty">${btn('dec',i,'−')}<b>${l.qty}</b>${btn('inc',i,'+')}</span></td><td><input data-disc="${i}" inputmode="decimal" value="${l.discount?l.discount/100:''}"></td><td>${money(l.p.price*l.qty-l.discount)}</td><td>${btn('del',i,'×','danger')}</td></tr>`)):'<div class="empty">السلة فارغة</div>';
  drawTotals();
}
function drawTotals(){
  const t=cartTotals(sale.cart,Math.max(0,piasters(sale.discount)||0)), paid=piasters(sale.tendered)||0;
  $('#totals').innerHTML=`<div class="row"><span>الإجمالي الفرعي</span><span>${egp(t.subtotal)}</span></div>
   <div class="row"><span>الخصم</span><span>${egp(t.itemDiscount+t.invoiceDiscount)}</span></div>
   ${t.tax?`<div class="row"><span>${t.included?'ضريبة (ضمن السعر)':'الضريبة'}</span><span>${egp(t.tax)}</span></div>`:''}
   <div class="row total"><b>المطلوب</b><span class="big">${egp(t.total)}</span></div>
   ${sale.method==='cash'&&paid>t.total?`<div class="row"><span>الباقي للعميل</span><b class="pos">${egp(paid-t.total)}</b></div>`:''}<br>`;
  $('#payBtn').disabled=!sale.cart.length;
}

function render(){
  if(!user || $('#app').classList.contains('hidden')) return;
  charts.forEach(c=>c.destroy()); charts=[];
  const pages=PAGES.filter(p=>!p[3]||isAdmin());
  if(!pages.some(p=>p[0]===page)) page='pos';
  $('#title').textContent=PAGES.find(p=>p[0]===page)[2];
  $('#subtitle').textContent=state.settings.store_name+(state.settings.demo?' • بيانات تجريبية':'');
  $('#who').textContent='👤 '+user.name;
  const nav=list=>list.map(([id,i,l])=>`<button class="nav ${page===id?'on':''}" data-act="go" data-id="${id}"><i>${i}</i>${l}</button>`).join('');
  $('#sideNav').innerHTML=nav(pages);
  $('#bottomNav').innerHTML=nav(pages.slice(0,4))+(pages.length>4?'<button class="nav" data-act="more"><i>☰</i>المزيد</button>':'');
  const a=document.activeElement?.id;
  $('#view').innerHTML=views[page]();
  if(a==='search'&&$('#search')){ const s=$('#search'); s.focus(); s.setSelectionRange(s.value.length,s.value.length) }
  if(page==='pos') drawPos();
  if(page==='reports') drawCharts();
}
// عند وصول تحديث من السحابة
function refresh(){ if(page==='pos' && $('#scan') && myShift()) drawPos(); else render() }

function drawCharts(){
  if(!window.Chart) return;
  const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  Chart.defaults.font.family='Cairo'; Chart.defaults.color=css('--muted'); Chart.defaults.borderColor=css('--line');
  const r=report(...range), d=[...r.daily].reverse();
  const opts=(x={})=>({responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',rtl:true}},...x});
  charts.push(new Chart($('#c1'),{type:'bar',data:{labels:d.map(x=>x.day.slice(5)),datasets:[{label:'المبيعات',data:d.map(x=>x.revenue/100),backgroundColor:css('--gold'),borderRadius:5},{label:'صافي الربح',data:d.map(x=>x.net/100),backgroundColor:css('--green'),borderRadius:5}]},options:opts()}));
  charts.push(new Chart($('#c2'),{type:'doughnut',data:{labels:r.top.map(t=>t.name),datasets:[{data:r.top.map(t=>t.qty),backgroundColor:['#C5A059','#415A77','#B23A48','#1E7F5C','#7B6D8D','#D98E5F','#8A93A6','#D4B470'],borderWidth:0}]},options:opts({cutout:'62%'})}));
}