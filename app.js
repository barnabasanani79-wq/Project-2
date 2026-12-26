// Folio stores a local planning ledger. No funds are moved by this application.
const $ = id => document.getElementById(id);
const icons = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const buckets = [
  {name:'Needs', color:'#168e80', class:'mint'},
  {name:'Wants', color:'#6b8ce5', class:'blue'},
  {name:'Savings', color:'#a38ae5', class:'purple'},
  {name:'Emergency', color:'#efad55', class:'amber'},
  {name:'Investment', color:'#4db6cf', class:'blue'}
];
const categories = [
  {name:'Housing',bucket:'Needs'}, {name:'Groceries',bucket:'Needs'},
  {name:'Transport',bucket:'Needs'}, {name:'Bills',bucket:'Needs'},
  {name:'Dining',bucket:'Wants'}, {name:'Shopping',bucket:'Wants'},
  {name:'Entertainment',bucket:'Wants'}, {name:'Other',bucket:'Wants'},
  {name:'Savings',bucket:'Savings'}, {name:'Emergency',bucket:'Emergency'},
  {name:'Investment',bucket:'Investment'}
];
const dateISO = (d = new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const daysAgo = n => {const d=new Date(); d.setDate(d.getDate()-n); return dateISO(d);};
const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const categoryBucket = c => categories.find(x=>x.name===c)?.bucket || 'Wants';
const sample = () => ({
  version:1, split:[50,20,10,15,5],
  limits:{Dining:12000,Shopping:15000,Entertainment:8000,Other:10000},
  goals:[{id:uid(),name:'Emergency fund',bucket:'Emergency',target:300000},{id:uid(),name:'Summer getaway',bucket:'Savings',target:120000}],
  bills:[], demo:true,
  transactions:[
    {id:uid(),type:'income',name:'Project payment',amount:420000,date:daysAgo(5),category:'Income'},
    {id:uid(),type:'expense',name:'Monthly rent',amount:125000,date:daysAgo(4),category:'Housing'},
    {id:uid(),type:'expense',name:'Fresh Market',amount:8640,date:daysAgo(2),category:'Groceries'},
    {id:uid(),type:'expense',name:'Coffee & lunch',amount:3850,date:daysAgo(1),category:'Dining'},
    {id:uid(),type:'expense',name:'Streaming',amount:1599,date:daysAgo(1),category:'Entertainment'},
    {id:uid(),type:'expense',name:'City transit',amount:4500,date:daysAgo(0),category:'Transport'}
  ]
});
const storageKey='folio-workspace-v1';
let state;
try {state=JSON.parse(localStorage.getItem(storageKey));} catch {state=null;}
if (!state || state.version!==1 || !Array.isArray(state.transactions)) state=sample();
let view='overview';
let toastTimer;
function save(){
  try {localStorage.setItem(storageKey,JSON.stringify(state));}
  catch {toast('Browser storage unavailable. Changes will last for this session.');}
}
function toast(message){
  $('toast').textContent=message; $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000);
}
function stats(){
  const income=state.transactions.filter(t=>t.type==='income').reduce((a,t)=>a+t.amount,0);
  const expenses=state.transactions.filter(t=>t.type==='expense').reduce((a,t)=>a+t.amount,0);
  let allocated=0;
  const amounts=state.split.map((p,i)=>{const a=i===4?income-allocated:Math.floor(income*p/100);allocated+=a;return a;});
  const spent=buckets.map(b=>state.transactions.filter(t=>t.type==='expense' && categoryBucket(t.category)===b.name).reduce((a,t)=>a+t.amount,0));
  const unpaid=state.bills.filter(b=>!b.paid).reduce((a,b)=>a+b.amount,0);
  const reserved=amounts.slice(2).reduce((a,v,i)=>a+Math.max(0,v-spent[i+2]),0);
  const protectedNeeds=Math.max(0,amounts[0]-spent[0],unpaid);
  const cash=income-expenses;
  return {income,expenses,amounts,spent,cash,unpaid,safe:Math.max(0,Math.min(amounts[1]-spent[1],cash-protectedNeeds-reserved)),shortfall:Math.max(0,protectedNeeds+reserved-cash)};
}
function categorySpent(name){return state.transactions.filter(t=>t.type==='expense'&&t.category===name).reduce((a,t)=>a+t.amount,0);}
function getAlerts(s){
  const alerts=[];
  if(s.shortfall>0) alerts.push({title:'Protected funds are short',text:'Review bills and goals. Shortfall of '+money(s.shortfall)+'.'});
  Object.entries(state.limits).forEach(([name,limit])=>{
    const used=categorySpent(name);
    if(limit>0&&used>=limit*.7) alerts.push({title:name+' limit '+(used>=limit?'reached':'approaching'),text:money(used)+' spent of '+money(limit)+'.'});
  });
  if(s.unpaid>s.amounts[0]-s.spent[0]) alerts.push({title:'Upcoming bills need attention',text:money(s.unpaid)+' in unpaid bills exceeds the remaining needs allocation.'});
  return alerts;
}
function navigate(next){view=next;render();window.scrollTo({top:0,behavior:'smooth'});}
function heading(kicker,title,sub,action=''){
  return '<div class="page-heading"><div><p class="eyebrow">'+kicker+'</p><h1>'+title+'</h1><p class="subtitle">'+sub+'</p></div>'+action+'</div>';
}
function section(title,sub,action=''){
  return '<div class="section-head"><div><h2>'+title+'</h2><p>'+sub+'</p></div>'+action+'</div>';
}
function linkButton(label,dest){return '<button class="text-button" data-go="'+dest+'">'+label+' '+icons('arrow')+'</button>';}
function metric(label,value,note,icon,shade){
  return '<div class="card metric"><span class="metric-icon '+shade+'">'+icons(icon)+'</span><div><div class="metric-label">'+label+'</div><div class="metric-value">'+value+'</div><div class="metric-note">'+note+'</div></div></div>';
}
function allocation(s){
  let pos=0;
  const stops=buckets.map((b,i)=>{const start=pos;pos+=s.income?s.amounts[i]/s.income*100:0;return b.color+' '+start+'% '+pos+'%';}).join(',');
  return '<div class="allocation-body"><div class="donut" role="img" aria-label="Income allocation by bucket" style="background:'+(s.income?'conic-gradient('+stops+')':'#e5eaf0')+'"><div class="donut-center"><strong>'+money(s.income)+'</strong><small>Total income</small></div></div><div class="legend">'+buckets.map((b,i)=>'<div class="legend-row"><span class="legend-name"><i class="swatch" style="background:'+b.color+'"></i>'+b.name+'</span><strong>'+money(s.amounts[i])+'</strong></div>').join('')+'</div></div>';
}
function limitRows(){
  const entries=Object.entries(state.limits);
  return entries.length?entries.map(([name,limit])=>{
    const spent=categorySpent(name),pct=limit?Math.min(100,spent/limit*100):100;
    const color=pct>=90?'#e8a043':pct>=70?'#7492e5':'#169987';
    return '<div class="limit-item"><div class="limit-label"><strong>'+esc(name)+'</strong><span>'+money(spent)+' / '+money(limit)+'</span></div><div class="progress"><i style="width:'+pct+'%;background:'+color+'"></i></div></div>';
  }).join(''):'<p class="muted">No limits set yet.</p>';
}
function txRows(list){
  return list.length?list.map(t=>{
    const isIn=t.type==='income',b=buckets.find(x=>x.name===categoryBucket(t.category))||buckets[0];
    return '<div class="transaction"><div class="tx-left"><span class="tx-icon '+(isIn?'mint':b.class)+'">'+icons(isIn?'in':'out')+'</span><div><div class="tx-name">'+esc(t.name)+'</div><div class="tx-meta">'+esc(isIn?'Income':t.category)+' · '+esc(t.date)+'</div></div></div><strong class="'+(isIn?'positive':'negative')+'">'+(isIn?'+':'−')+money(t.amount)+'</strong></div>';
  }).join(''):'<div class="empty">No transactions yet. Add your first entry.</div>';
}
function sortedTx(){return [...state.transactions].sort((a,b)=>b.date.localeCompare(a.date));}
function overview(s){
  const d=new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
  return heading('Personal finance','Money overview','Your income, spending and goals at a glance.','<span class="pill">'+icons('calendar')+d+'</span>')+
    '<section class="hero"><div class="hero-copy"><div class="hero-label">'+icons('wallet')+' Safe to spend</div><div class="amount">'+money(s.safe)+'</div><p>Available within your wants budget after protected funds.</p></div><div class="hero-art" aria-hidden="true"><svg viewBox="0 0 240 145" fill="none"><defs><linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#70ebc3" stop-opacity=".85"/><stop offset="1" stop-color="#70ebc3" stop-opacity=".12"/></linearGradient><linearGradient id="lineFill"><stop stop-color="#68e7bc"/><stop offset="1" stop-color="#d1ffec"/></linearGradient></defs><g stroke="#a4f5d1" stroke-opacity=".18"><path d="M12 35H230M12 65H230M12 95H230M12 125H230"/><path d="M35 17V130M80 17V130M125 17V130M170 17V130M215 17V130"/></g><g fill="url(#barFill)"><rect x="22" y="96" width="24" height="32" rx="5"/><rect x="62" y="79" width="24" height="49" rx="5"/><rect x="102" y="85" width="24" height="43" rx="5"/><rect x="142" y="57" width="24" height="71" rx="5"/><rect x="182" y="32" width="24" height="96" rx="5"/></g><path d="M15 83 55 65 94 74 135 43 175 49 219 15" stroke="url(#lineFill)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="219" cy="15" r="5" fill="#d1ffec"/></svg></div></section>'+
    '<div class="metrics">'+metric('Total income',money(s.income),'Recorded income','in','mint')+metric('Total expenses',money(s.expenses),'Recorded spending','out','blue')+metric('Cash balance',money(s.cash),'Income less expenses','wallet','purple')+'</div>'+
    (s.shortfall?'<div class="notice">Protected funds are short by '+money(s.shortfall)+'. Review your budget.</div>':'')+
    '<div class="dashboard-grid"><section class="card panel">'+section('Income allocation','Your five planning buckets',linkButton('Edit','budget'))+allocation(s)+'</section>'+
    '<section class="card panel">'+section('Spending limits','Category spending vs. limits',linkButton('Manage','budget'))+limitRows()+'</section></div>'+
    '<section class="card panel">'+section('Recent activity','Latest entries in your ledger',linkButton('View all','activity'))+txRows(sortedTx().slice(0,4))+'</section>'+
    '<p class="muted" style="font-size:12px;margin:16px 2px">'+(state.demo?'Sample data is loaded. Clear it in Transactions to start your own ledger. ':'')+'All figures reflect recorded entries across your ledger.</p>';
}
function budget(s){
  return heading('Planning','Budget & limits','Adjust your allocation and keep upcoming bills protected.')+
    '<div class="dashboard-grid"><section class="card panel">'+section('Income split','Percentages must total 100%', '<button class="secondary" data-action="split">Edit split</button>')+allocation(s)+'</section>'+
    '<section class="card panel">'+section('Spending limits','Limits apply to recorded expenses', '<button class="secondary" data-action="limit">Set limit</button>')+limitRows()+'</section></div>'+
    '<section class="card panel">'+section('Upcoming bills','Unpaid bills are reserved in your safe-spending estimate','<button class="secondary" data-action="bill">Add bill</button>')+
    (state.bills.length?state.bills.map(b=>'<div class="transaction"><div><strong>'+esc(b.name)+'</strong><div class="tx-meta">'+esc(b.date)+' · '+(b.paid?'Paid':'Unpaid')+'</div></div><div class="row"><strong>'+money(b.amount)+'</strong> '+(!b.paid?'<button class="text-button" data-pay="'+esc(b.id)+'">Mark paid</button>':'')+'</div></div>').join(''):'<div class="empty">No upcoming bills recorded.</div>')+'</section>';
}
function activity(){
  return heading('Ledger','Transactions','Review, import and manage your recorded activity.','<button class="secondary" data-action="import">'+icons('upload')+' Import CSV</button>')+
    '<section class="card panel">'+section('All activity','Income and expenses','<button class="text-button" data-action="export">Export CSV</button>')+
    sortedTx().map(t=>'<div class="row" style="gap:10px">'+ '<div style="flex:1">'+txRows([t])+'</div><button class="text-button" data-delete="'+esc(t.id)+'">Delete</button></div>').join('')+
    (!state.transactions.length?'<div class="empty">No transactions yet.</div>':'')+'</section>'+
    '<div class="form-actions"><button class="secondary" data-action="clear">Clear ledger</button></div>';
}
function goals(s){
  return heading('Progress','Savings goals','Track planning allocations against your targets.','<button class="secondary" data-action="goal">'+icons('plus')+' Add goal</button>')+
    '<div class="notice">Goal progress uses allocated bucket amounts, not verified bank balances. Multiple goals in the same bucket share that allocation.</div>'+
    '<div class="two-col">'+state.goals.map(g=>{
      const i=buckets.findIndex(b=>b.name===g.bucket),value=Math.max(0,s.amounts[i]-s.spent[i]),pct=Math.min(100,value/g.target*100);
      return '<section class="card panel"><span class="metric-icon purple">'+icons('target')+'</span><h2 style="margin-top:14px">'+esc(g.name)+'</h2><p class="muted">'+esc(g.bucket)+'</p><strong>'+money(value)+' / '+money(g.target)+'</strong><div class="progress" style="margin-top:12px"><i style="width:'+pct+'%;background:'+buckets[i].color+'"></i></div><div class="form-actions"><button class="text-button" data-goal-delete="'+esc(g.id)+'">Remove goal</button></div></section>';
    }).join('')+'</div>';
}
const investments=[
  ['High-yield savings','Low','Immediate','Bank-specific','Possible account fees','Short term','Rates can change and inflation can erode purchasing power. Eligible deposits may have FDIC coverage.'],
  ['Certificate of deposit','Low','At maturity','Bank-specific','Possible early withdrawal penalty','Months to years','Early access may cost money. Check insurance eligibility and terms.'],
  ['Treasury bills','Low','Best at maturity',' $100 via TreasuryDirect','Intermediary fees may apply','4–52 weeks','Selling early can result in a loss. TreasuryDirect imposes a 45-day transfer restriction.'],
  ['Government money market fund','Low','Usually business days','Fund-specific','Expense ratio','Short term','Not FDIC insured. Yield changes and losses are possible.'],
  ['Short-term bond fund','Moderate','Usually business days','Fund-specific','Expense ratio and possible trading costs','2–5 years','Interest rate and credit changes can reduce value.'],
  ['Broad stock index fund','High','Usually market hours for ETFs','Share price or fractional minimum','Expense ratio and possible spreads','5+ years','Market declines can cause substantial losses, even with diversification.']
];
function invest(){
  return heading('Learning center','Investment options','Compare general product characteristics and understand the risks.')+
    '<div class="notice">Educational information only. No returns are guaranteed. Product terms and minimums vary. Consider your time horizon, access needs and ability to absorb losses.</div>'+
    '<div class="filter-bar"><label>Risk <select id="riskFilter"><option value="All">All risks</option><option>Low</option><option>Moderate</option><option>High</option></select></label><label>Horizon <select id="horizonFilter"><option value="All">All horizons</option><option value="Short">Short term</option><option value="Medium">Medium term</option><option value="Long">Long term</option></select></label></div>'+
    '<div class="invest-grid">'+investments.map(v=>'<section class="card panel invest-card" data-risk="'+v[1]+'" data-horizon="'+(v[1]==='High'?'Long':v[1]==='Moderate'?'Medium':'Short')+'"><span class="risk-tag '+(v[1]==='High'?'high':v[1]==='Moderate'?'medium':'')+'">'+v[1]+' relative risk</span><h2 style="margin-top:10px">'+v[0]+'</h2><dl><dt>Liquidity</dt><dd>'+v[2]+'</dd><dt>Minimum</dt><dd>'+v[3]+'</dd><dt>Costs</dt><dd>'+v[4]+'</dd><dt>Horizon</dt><dd>'+v[5]+'</dd></dl><p><strong>Key risks</strong> · '+v[6]+'</p></section>').join('')+'</div><p id="filterEmpty" class="empty hidden">No options match these filters.</p>'+
    '<p class="muted" style="margin-top:18px">Further reading <a href="https://www.investor.gov/introduction-investing/investing-basics/investment-products" target="_blank" rel="noopener noreferrer">Investor.gov</a> · <a href="https://www.fdic.gov/resources/deposit-insurance/" target="_blank" rel="noopener noreferrer">FDIC</a> · <a href="https://www.treasurydirect.gov/" target="_blank" rel="noopener noreferrer">TreasuryDirect</a></p>';
}
function render(){
  const names={overview:'Overview',budget:'Budget & limits',activity:'Transactions',goals:'Goals',invest:'Investments'};
  $('crumb').textContent=names[view];
  document.querySelectorAll('.nav-item').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false');});
  const s=stats();
  $('alertDot').classList.toggle('hidden',!getAlerts(s).length);
  $('content').innerHTML=({overview:()=>overview(s),budget:()=>budget(s),activity,goals:()=>goals(s),invest})[view]();
}
function openModal(html){$('modalContent').innerHTML=html;$('modal').showModal();}
function formWrap(title,description,fields,kind,button='Save'){
  return '<h2>'+title+'</h2><p class="subtitle">'+description+'</p><form id="modalForm" data-kind="'+kind+'">'+fields+'<div class="form-actions"><button type="submit" class="primary">'+button+'</button></div></form>';
}
function field(label,name,type='text',extra=''){
  return '<label class="field">'+label+'<input name="'+name+'" type="'+type+'" '+extra+' required></label>';
}
function selectField(label,name,options){
  return '<label class="field">'+label+'<select name="'+name+'">'+options.map(o=>'<option value="'+esc(o)+'">'+esc(o)+'</option>').join('')+'</select></label>';
}
const amountField = () => field('Amount ($)','amount','number','min="0.01" max="100000000" step="0.01"');
function transactionModal(){
  openModal(formWrap('Add transaction','Record income or an expense in your local ledger.',
    selectField('Type','type',['Expense','Income'])+field('Description','name','text','maxlength="80" placeholder="e.g. Project payment"')+
    amountField()+selectField('Category','category',categories.map(c=>c.name))+field('Date','date','date','value="'+dateISO()+'"'),'transaction','Add entry'));
  const preview=document.createElement('div');
  preview.id='spendingPreview';preview.className='form-preview';preview.textContent='Enter an amount to preview its effect.';
  $('modalForm').querySelector('.form-actions').before(preview);
  $('modalForm').addEventListener('input',updatePreview);
  $('modalForm').addEventListener('change',updatePreview);
  function updatePreview(){
    const form=$('modalForm'),data=new FormData(form),amount=Math.round(Number(data.get('amount'))*100),s=stats();
    if(data.get('type')==='Income'){preview.className='form-preview';preview.textContent='Income will be split using your current percentages.';return;}
    if(!Number.isFinite(amount)||amount<=0){preview.className='form-preview';preview.textContent='Enter an amount to preview its effect.';return;}
    const category=data.get('category'),limit=state.limits[category],remaining=limit==null?null:limit-categorySpent(category)-amount;
    const warning=(remaining!==null&&remaining<0)||(categoryBucket(category)==='Wants'&&amount>s.safe);
    preview.className='form-preview'+(warning?' warning':'');
    preview.textContent=warning?'Warning: this expense exceeds a limit or your safe-to-spend amount.':remaining!==null?money(remaining)+' would remain in this category limit.':'Cash balance after entry would be '+money(s.cash-amount)+'.';
  }
}
function action(name){
  if(name==='split'){
    openModal(formWrap('Edit income split','Percentages must add up to 100%. These apply to recorded income.',
      buckets.map((b,i)=>field(b.name+' (%)','p'+i,'number','min="0" max="100" step="1" value="'+state.split[i]+'"')).join(''),'split'));
  } else if(name==='limit'){
    openModal(formWrap('Set spending limit','Set a ledger-wide spending limit for a category.',
      selectField('Category','category',categories.filter(c=>c.bucket==='Wants'||c.bucket==='Needs').map(c=>c.name))+amountField(),'limit'));
  } else if(name==='bill'){
    openModal(formWrap('Add upcoming bill','Unpaid bills are protected in the spending estimate.',
      field('Bill name','name','text','maxlength="80"')+amountField()+field('Due date','date','date','value="'+dateISO()+'"'),'bill'));
  } else if(name==='goal'){
    openModal(formWrap('Add savings goal','Goals track unspent allocation in the selected bucket.',
      field('Goal name','name','text','maxlength="80"')+selectField('Bucket','bucket',['Savings','Emergency','Investment'])+amountField(),'goal'));
  } else if(name==='import'){
    openModal(formWrap('Import transactions','Use CSV columns type, name, amount, date, category. Types are income or expense. Dates use YYYY-MM-DD.',
      '<label class="field">CSV file<input type="file" name="file" accept=".csv,text/csv" required></label><p class="muted">Expense categories must match the app categories. Export your ledger for an example format.</p>','import','Import'));
  } else if(name==='export'){
    const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';
    const rows=[['type','name','amount','date','category'],...state.transactions.map(t=>[t.type,t.name,(t.amount/100).toFixed(2),t.date,t.category])];
    const blob=new Blob([rows.map(r=>r.map(quote).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='folio-ledger.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Ledger exported');
  } else if(name==='clear'){
    openModal(formWrap('Clear ledger?','This permanently removes transactions and bills from this browser. Export first if you need a copy.',
      '<p class="muted">Your allocation settings and goals will be kept.</p>','clear','Clear ledger'));
  }
}
function showAlerts(){
  const alerts=getAlerts(stats());
  openModal('<h2>Notifications</h2><p class="subtitle">Warnings based on your recorded ledger.</p>'+
    (alerts.length?alerts.map(a=>'<div class="notice"><strong>'+esc(a.title)+'</strong><div>'+esc(a.text)+'</div></div>').join(''):'<div class="empty">You are all caught up. No active warnings.</div>'));
}
function parseCSV(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(cell);cell='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('CSV has an unclosed quoted field.');
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
async function importCSV(file){
  if(!file||file.size>2000000)throw Error('Choose a CSV file under 2 MB.');
  const rows=parseCSV((await file.text()).replace(/^\uFEFF/,''));
  const headers=(rows.shift()||[]).map(s=>s.trim().toLowerCase());
  if(['type','name','amount','date','category'].some(k=>!headers.includes(k)))throw Error('CSV must include type, name, amount, date, category.');
  const incoming=rows.map((r,i)=>{
    const get=k=>(r[headers.indexOf(k)]||'').trim();
    const type=get('type').toLowerCase(),name=get('name'),amount=Math.round(Number(get('amount'))*100),date=get('date'),category=get('category');
    if(!['income','expense'].includes(type)||!name||!Number.isSafeInteger(amount)||amount<=0||amount>10000000000||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||
      (type==='expense'&&!categories.some(c=>c.name===category)))throw Error('Invalid data on CSV row '+(i+2)+'.');
    return {id:uid(),type,name:name.slice(0,80),amount,date,category:type==='income'?'Income':category};
  });
  if(!incoming.length)throw Error('No transactions found.');
  const signature=t=>[t.type,t.name,t.amount,t.date,t.category].join('|');
  const seen=new Set(state.transactions.map(signature));let count=0;
  incoming.forEach(t=>{const key=signature(t);if(!seen.has(key)){state.transactions.push(t);seen.add(key);count++;}});
  return count;
}
document.addEventListener('submit',async e=>{
  if(e.target.id!=='modalForm')return;
  e.preventDefault();const form=e.target,data=new FormData(form),kind=form.dataset.kind;
  const amount=Math.round(Number(data.get('amount'))*100);
  try{
    if(kind==='transaction'){
      if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Enter a valid amount.');
      const type=String(data.get('type')).toLowerCase();
      state.transactions.push({id:uid(),type,name:String(data.get('name')).trim(),amount,date:data.get('date'),category:type==='income'?'Income':data.get('category')});
    }else if(kind==='split'){
      const split=buckets.map((_,i)=>Number(data.get('p'+i)));
      if(split.reduce((a,b)=>a+b,0)!==100)throw Error('Percentages must total 100%.');
      state.split=split;
    }else if(kind==='limit'){state.limits[data.get('category')]=amount;}
    else if(kind==='bill'){state.bills.push({id:uid(),name:String(data.get('name')).trim(),amount,date:data.get('date'),paid:false});}
    else if(kind==='goal'){state.goals.push({id:uid(),name:String(data.get('name')).trim(),bucket:data.get('bucket'),target:amount});}
    else if(kind==='clear'){state.transactions=[];state.bills=[];state.demo=false;}
    else if(kind==='import'){const count=await importCSV(data.get('file'));toast('Imported '+count+' new entries');}
    save();$('modal').close();render();if(kind!=='import')toast(kind==='clear'?'Ledger cleared':'Changes saved');
  }catch(err){
    let msg=form.querySelector('.form-error');
    if(!msg){msg=document.createElement('p');msg.className='form-error notice';form.appendChild(msg);}
    msg.textContent=err.message;
  }
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.view||b.dataset.go){navigate(b.dataset.view||b.dataset.go);return;}
  if(b.dataset.action){action(b.dataset.action);return;}
  if(b.dataset.delete){if(confirm('Delete this transaction?')){state.transactions=state.transactions.filter(t=>t.id!==b.dataset.delete);save();render();toast('Transaction deleted');}return;}
  if(b.dataset.goalDelete){if(confirm('Remove this goal?')){state.goals=state.goals.filter(g=>g.id!==b.dataset.goalDelete);save();render();toast('Goal removed');}return;}
  if(b.dataset.pay){
    const bill=state.bills.find(x=>x.id===b.dataset.pay);
    if(bill&&confirm('Record this bill as paid and add an expense?')){
      bill.paid=true;state.transactions.push({id:uid(),type:'expense',name:bill.name,amount:bill.amount,date:dateISO(),category:'Bills'});save();render();toast('Bill marked paid');
    }
  }
});
$('addButton').addEventListener('click',transactionModal);
$('alertsButton').addEventListener('click',showAlerts);
$('closeModal').addEventListener('click',()=>$('modal').close());
$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close();}});
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();navigate('overview');});
document.addEventListener('change',e=>{
  if(!['riskFilter','horizonFilter'].includes(e.target.id))return;
  const risk=$('riskFilter').value,horizon=$('horizonFilter').value;
  let visible=0;
  document.querySelectorAll('.invest-card').forEach(card=>{
    const match=(risk==='All'||card.dataset.risk===risk)&&(horizon==='All'||card.dataset.horizon===horizon);
    card.classList.toggle('hidden',!match);if(match)visible++;
  });
  $('filterEmpty').classList.toggle('hidden',visible>0);
});
render();
