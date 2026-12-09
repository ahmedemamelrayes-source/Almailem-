/* acc-addon2.js — متوافق مع v2.6 و v2.8 (يدمج مصروفات الحسابات العامة) */
/* المكتب + الحساب الشخصي. يحتاج office_personal.sql */
(function(){
  const H = esc, e3 = f3;
  const OC = ['إيجار','رواتب','كهرباء وماء','إنترنت واتصالات','مواصلات','أدوات مكتبية','أخرى'];
  const PC = ['طعام','سكن','مواصلات','فواتير','صحة','ترفيه','أخرى'];
  
  window.OF = {sub:'o', m:today().slice(0,7), o:null, p:null, miss:false, err:'', form:null};
  const tbl = () => OF.sub === 'p' ? 'personal_entries' : 'office_entries';
  let _loading = false;

  window.ofLoad = async function(){
    if (_loading) return;
    _loading = true;
    try {
      // 1. قراءة مصروفات المكتب المستقلة
      const a = await sb.from('office_entries').select('*').is('deleted_at', null).order('entry_date', {ascending:false});
      OF.miss = !!a.error;
      OF.err = a.error ? ('office_entries: ' + a.error.message) : '';
      OF.o = a.error ? [] : (a.data || []).map(x => ({...x, _src: 'ofc'}));

      // 2. قراءة المصروفات العامة (بدون ربط) من شاشة الحسابات
      let eQuery = sb.from('expenses').select('*')
          .is('deleted_at', null)
          .is('contract_id', null)
          .is('account_id', null)
          .is('material_category', null);
      
      if (S.pid !== 'all') eQuery = eQuery.eq('project_id', S.pid);
      
      const e = await eQuery;
      if (!e.error && e.data) {
          const expItems = e.data.map(x => ({
              id: x.id,
              entry_date: x.entry_date,
              category: x.grp === 'supplement' ? 'ملحق' : 'أخرى',
              description: x.description,
              amount: x.actual,
              employee: null,
              kind: 'out',
              _src: 'exp', // علامة إن ده جاي من شاشة الحسابات
              _orig: x
          }));
          OF.o = [...OF.o, ...expItems];
      }

      // ترتيب الدمج
      OF.o.sort((a,b) => (a.entry_date||'') < (b.entry_date||'') ? 1 : -1);

      OF.p = [];
      if (ADM()) {
        const b = await sb.from('personal_entries').select('*').is('deleted_at', null).order('entry_date', {ascending:false});
        if (b.error) { OF.miss = true; OF.err = 'personal_entries: ' + b.error.message; }
        else OF.p = b.data || [];
      }
    } finally {
      _loading = false;
      render();
    }
  };

  function ofV(){
    if (OF.o === null) return '<div class="card k">جاري التحميل...</div>';
    if (OF.miss) return '<div class="card k">شغّل ملف office_personal.sql في Supabase مرة واحدة لتفعيل هذه الشاشة.</div><div class="card k" style="direction:ltr;text-align:left">' + H(OF.err) + '</div>';
    const P = OF.sub === 'p' && ADM();
    const cats = P ? PC : OC;
    const F = OF.form;
    const L = (P ? OF.p : OF.o).filter(r => (r.entry_date || '').slice(0,7) === OF.m);
    const outs = L.filter(r => r.kind !== 'in');
    const out = sum(outs, 'amount');
    const inn = sum(L.filter(r => r.kind === 'in'), 'amount');
    const by = {}, emp = {};
    outs.forEach(r => {
      by[r.category] = (by[r.category] || 0) + (+r.amount || 0);
      if (r.category === 'رواتب' && r.employee) emp[r.employee] = (emp[r.employee] || 0) + (+r.amount || 0);
    });
    const r0 = F && F.id ? L.concat(P ? OF.p : OF.o).find(x => x.id === F.id) || {} : {};
    const isExpSrc = r0._src === 'exp';
    
    const form = F ? `<div class="card np">
      ${isExpSrc ? '<div class="k" style="color:var(--b);margin-bottom:8px">⚠️ هذا المصروف مسجل في شاشة "الحسابات". أي تعديل هنا سيؤثر على الحسابات أيضاً.</div>' : ''}
      <label>التاريخ</label><input id="od" type="date" value="${r0.entry_date || (OF.m === today().slice(0,7) ? today() : OF.m + '-01')}">
      ${P ? `<label>النوع</label><select id="ok"><option value="out" ${r0.kind !== 'in' ? 'selected' : ''}>مصروف</option><option value="in" ${r0.kind === 'in' ? 'selected' : ''}>دخل</option></select>` : ''}
      <label>التصنيف</label><select id="oc" ${isExpSrc?'disabled':''}>${cats.map(c => `<option ${r0.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
      ${P ? '' : `<label>الموظف (للرواتب)</label><input id="oe" value="${H(r0.employee || '')}">`}
      <label>البيان</label><input id="os" value="${H(r0.description || '')}">
      <label>المبلغ (د.ك)</label><input id="oa" type="number" step="0.001" inputmode="decimal" value="${r0.amount ?? ''}">
      <p><button onclick="ofSave()">حفظ</button> <button class="s" onclick="OF.form=null;render()">إلغاء</button></p></div>` : '';
      
    const tabs = `<div class="np" style="display:flex;gap:6px;margin-bottom:10px"><button class="${OF.sub === 'o' ? '' : 's'}" style="flex:1" onclick="OF.sub='o';OF.form=null;render()">المكتب</button>${ADM() ? `<button class="${P ? '' : 's'}" style="flex:1" onclick="OF.sub='p';OF.form=null;render()">شخصي</button>` : ''}</div>`;
    
    return tabs + `<div class="card"><div style="display:flex;gap:6px;align-items:center"><button class="s" onclick="OF.m=mshift(OF.m,-1);render()">‹</button><input type="month" value="${OF.m}" onchange="if(this.value){OF.m=this.value;render()}"><button class="s" onclick="OF.m=mshift(OF.m,1);render()">›</button></div>${P ? '<p class="k">خاص بك فقط. لا يدخل في أي تقرير أو إجمالي للشركة.</p>' : ''}</div>
      <div class="g"><div class="card"><div class="k">${P ? 'مصروفات الشهر' : 'مصروفات المكتب'}</div><div class="v no">${e3(out)}</div></div>${P ? `<div class="card"><div class="k">الدخل / الصافي</div><div class="v ok">${e3(inn)}</div><div class="k">الصافي ${e3(inn - out)}</div></div>` : `<div class="card"><div class="k">رواتب الشهر</div><div class="v">${e3(by['رواتب'] || 0)}</div><div class="k">إيجار ${e3(by['إيجار'] || 0)}</div></div>`}</div>
      ${Object.keys(by).length ? `<div class="card"><b>حسب التصنيف</b>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="row"><span>${H(c)}</span><span class="amt">${e3(v)}</span></div>`).join('')}</div>` : ''}
      ${Object.keys(emp).length ? `<div class="card"><b>الرواتب حسب الموظف</b>${Object.entries(emp).map(([c, v]) => `<div class="row"><span>${H(c)}</span><span class="amt">${e3(v)}</span></div>`).join('')}</div>` : ''}
      ${W() ? '<p class="np"><button onclick="OF.form={id:null};render()">إضافة</button></p>' : ''}${form}
      <div class="card">${L.map(r => `<div class="row"><div>${H(r.description || '-')}<div class="k">${fd(r.entry_date)} · ${H(r.category)}${r.employee ? ' · ' + H(r.employee) : ''} ${r._src === 'exp' ? '· <span style="color:var(--b)">من الحسابات</span>' : ''}</div></div><div><div class="amt ${r.kind === 'in' ? 'ok' : 'no'}">${e3(r.amount)}</div>${W() ? `<span class="np"><a onclick="OF.form={id:'${r.id}', _src:'${r._src}'};render()">تعديل</a> · <a class="no" onclick="ofDel('${r.id}', '${r._src}')">حذف</a></span>` : ''}</div></div>`).join('') || '<div class="k">لا توجد حركات في هذا الشهر</div>'}</div>`;
  }
  
  window.ofV = ofV;

  window.ofSave = async function(){
    const P = OF.sub === 'p';
    const F = OF.form;
    const date = $('#od').value;
    const desc = $('#os').value.trim();
    const amt = parseFloat($('#oa').value);

    if (!date || isNaN(amt) || !desc) return alert('أكمل التاريخ والبيان والمبلغ');

    if (F._src === 'exp') {
        // تحديث جدول المصروفات الرئيسي
        const o = {entry_date: date, month: date.slice(0,7), description: desc, actual: amt};
        const r = await sb.from('expenses').update(o).eq('id', F.id);
        if (err(r.error)) return;
        // تحديث المصفوفة المحلية عشان تتحدث باقي الشاشات فوراً
        const idx = S.E.findIndex(x => x.id === F.id);
        if (idx > -1) Object.assign(S.E[idx], o);
    } else {
        // تحديث جدول المكتب
        const o = {entry_date: date, category: $('#oc').value, description: desc, amount: amt};
        if (P) o.kind = $('#ok').value; else o.employee = ($('#oe').value || '').trim() || null;
        const id = F.id;
        const r = id ? await sb.from(tbl()).update(o).eq('id', id) : await sb.from(tbl()).insert(o);
        if (err(r.error)) return;
    }
    OF.form = null;
    ofLoad();
  };
  
  window.ofDel = async function(id, src){
    if (!confirm('حذف الحركة؟')) return;
    if (src === 'exp') {
        const r = await sb.from('expenses').update({deleted_at: new Date().toISOString()}).eq('id', id);
        if (err(r.error)) return;
        const idx = S.E.findIndex(x => x.id === id);
        if (idx > -1) S.E.splice(idx, 1);
    } else {
        const r = await sb.from(tbl()).update({deleted_at: new Date().toISOString()}).eq('id', id);
        if (err(r.error)) return;
    }
    ofLoad();
  };

  const _render = render, _go = go, _out = out;
  
  render = function(){
    const isOfc = S.tab === 'ofc';
    if (isOfc) S.tab = 'home';
    _render();
    if (isOfc) S.tab = 'ofc';
    
    const nav = document.querySelector('nav');
    if (nav) {
      let btn = Array.from(nav.querySelectorAll('button')).find(b => b.textContent === 'المكتب' || b.id === 'nof');
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'nof';
        btn.textContent = 'المكتب';
        btn.setAttribute('onclick', "go('ofc')");
        nav.insertBefore(btn, nav.children[3] || null);
      }
      if (isOfc) {
        document.querySelectorAll('nav button').forEach(b => b.classList.remove('on'));
        btn.className = 'on';
      }
    }
    
    if (isOfc && S.user && S.me && S.me.active) {
      const m = document.querySelector('main');
      if (m) m.innerHTML = ofV();
    }
  };
  
  go = function(t){
    _go(t);
    if (t === 'ofc' && OF.o === null) ofLoad();
  };
  
  out = async function(){
    OF.o = null; OF.p = null; OF.form = null; _loading = false;
    return _out();
  };

  if (S.user && S.me) render();
})();
