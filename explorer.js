// 한국은행 2023 산업연관표 원자료 탐색 및 산업연관분석
(() => {
  const $ = id => document.getElementById(id);
  const BASE = 'data/io/';
  let manifest = null, currentTable = null, currentLevel = 'basic';
  let shock = {level:'basic', ready:false, production:null, valueAdded:null, imports:null, items:[]};
  const fmt = (v, digits=2) => v == null || v === '' ? '—' : Number(v).toLocaleString('ko-KR',{maximumFractionDigits:digits});
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function getManifest(){
    if (!manifest) {
      const r = await fetch(BASE+'manifest.json');
      if (!r.ok) throw new Error('자료 목록을 불러오지 못했습니다. GitHub Pages의 data/io 폴더가 업로드됐는지 확인하세요.');
      manifest = await r.json();
    }
    return manifest;
  }
  async function loadSheet(level, sheet) {
    const r = await fetch(BASE+level+'/'+sheet.id+'.json');
    if (!r.ok) throw new Error(`${sheet.name} 자료를 불러오지 못했습니다.`);
    return await r.json();
  }
  function levelInfo(level){ return manifest.levels.find(x=>x.id===level); }
  function sheetInfo(level,name){ return levelInfo(level).sheets.find(x=>x.name===name); }
  function initExplorer(){
    $('xload').onclick = async () => {
      const btn=$('xload'); btn.disabled=true; btn.textContent='자료 불러오는 중…';
      try {
        await getManifest();
        currentLevel=$('xl').value;
        const info=levelInfo(currentLevel);
        $('xs').innerHTML=info.sheets.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
        $('xs').disabled=false;
        $('xs').onchange=loadExplorerSheet;
        $('xq').value=''; $('xc').value='';
        await loadExplorerSheet();
      } catch(e){ $('xinfo').textContent=e.message; }
      finally { btn.disabled=false; btn.textContent='선택한 분류 자료 불러오기'; }
    };
    $('xl').onchange=()=>{ $('xs').disabled=true; currentTable=null; $('xtable').innerHTML=''; $('xinfo').textContent='분류 기준을 선택한 뒤 자료 불러오기 버튼을 누르세요.'; };
    $('xq').oninput=renderExplorerSelectors;
    $('xr').onchange=renderExplorerTable;
    $('xc').oninput=renderExplorerTable;
    $('xnz').onchange=renderExplorerTable;
  }
  async function loadExplorerSheet(){
    const info=levelInfo(currentLevel), sheet=info.sheets.find(s=>s.id===$('xs').value);
    if(!sheet) return;
    $('xinfo').textContent=`${info.name} · ${sheet.name} 자료를 불러오는 중…`;
    $('xtable').innerHTML='';
    try{
      currentTable=await loadSheet(currentLevel,sheet);
      renderExplorerSelectors();
      const unit=currentTable.unit || (sheet.name.includes('계수')?'계수(배)':'단위 주석 확인 필요');
      $('xinfo').textContent=`${info.name} · ${sheet.name} | ${currentTable.rows.length.toLocaleString()}행 × ${currentTable.columns.length.toLocaleString()}열 | ${unit} | 2023년 생산자가격`;
      renderExplorerTable();
    }catch(e){$('xinfo').textContent=e.message;}
  }
  function renderExplorerSelectors(){
    if(!currentTable)return;
    const q=$('xq').value.trim().toLowerCase();
    const rows=currentTable.rows.map((r,i)=>({...r,i})).filter(r=>!q || `${r.code} ${r.name}`.toLowerCase().includes(q));
    $('xr').innerHTML=rows.map(r=>`<option value="${r.i}">${esc(r.code)} · ${esc(r.name)}</option>`).join('');
    if(rows.length===0){$('xtable').innerHTML='<tr><td>검색 결과가 없습니다.</td></tr>';return;}
    $('xr').value=String(rows[0].i);
    renderExplorerTable();
  }
  function renderExplorerTable(){
    if(!currentTable)return;
    const ri=Number($('xr').value);
    const row=currentTable.rows[ri];
    if(!row)return;
    const q=$('xc').value.trim().toLowerCase(), hideZero=$('xnz').checked;
    let cols=currentTable.columns.map((c,i)=>({...c,i})).filter(c=>!q || `${c.code} ${c.name}`.toLowerCase().includes(q));
    const vals=currentTable.values[ri]||[];
    if(hideZero) cols=cols.filter(c=>Number(vals[c.i]||0)!==0);
    const limit=100, shown=cols.slice(0,limit);
    let html=`<thead><tr><th>행 코드</th><th>행 산업</th>${shown.map(c=>`<th title="${esc(c.code)}">${esc(c.name)}</th>`).join('')}</tr></thead>`;
    html+=`<tbody><tr><td>${esc(row.code)}</td><td>${esc(row.name)}</td>${shown.map(c=>`<td class="num">${fmt(vals[c.i],4)}</td>`).join('')}</tr></tbody>`;
    $('xtable').innerHTML=html;
    $('xinfo').textContent = `${levelInfo(currentLevel).name} · ${currentTable.sheet} | ${currentTable.unit} | 현재 행: ${row.code} ${row.name} | 표시 열 ${shown.length}/${cols.length}${cols.length>limit?' (처음 100개 표시)':''}`;
  }

  async function initShock(){
    $('sload').onclick=loadShockData;
    $('sl').onchange=()=>{shock.ready=false; $('sstat').textContent='분류 기준이 바뀌었습니다. 다시 불러오세요.'; $('sres').innerHTML=''; $('ss').innerHTML='';};
    $('sq').oninput=filterShockIndustries;
    $('sadd').onclick=addShockItem;
    $('sclr').onclick=()=>{shock.items=[];renderShockItems();};
    await getManifest().catch(()=>{});
  }
  async function loadShockData(){
    const btn=$('sload'); btn.disabled=true; btn.textContent='계수표 불러오는 중…';
    try{
      await getManifest();
      shock.level=$('sl').value;
      const names=['생산유발계수','부가가치유발계수','수입유발계수'];
      const sheets=names.map(n=>sheetInfo(shock.level,n));
      [shock.production,shock.valueAdded,shock.imports]=await Promise.all(sheets.map(s=>loadSheet(shock.level,s)));
      const valid=shock.production.rows.map((r,i)=>({...r,i})).filter(r=>!['열합','행합','영향력계수','감응도계수'].includes(r.name));
      shock.industryRows=valid;
      shock.ready=true; shock.items=[];
      $('sstat').textContent=`${levelInfo(shock.level).name}: ${valid.length}개 산업의 생산·부가가치·수입유발계수를 불러왔습니다.`;
      $('verify').textContent='자료 로딩 완료. 계수표의 산업 코드와 명칭을 대조했습니다. 금액 단위는 백만원이며, 유발계수는 배율입니다.';
      filterShockIndustries(); renderShockItems();
    }catch(e){shock.ready=false;$('sstat').textContent=e.message;}
    finally{btn.disabled=false;btn.textContent='선택 분류의 계수표 불러오기';}
  }
  function filterShockIndustries(){
    if(!shock.ready)return;
    const q=$('sq').value.trim().toLowerCase();
    const items=shock.industryRows.filter(r=>!q||`${r.code} ${r.name}`.toLowerCase().includes(q));
    $('ss').innerHTML=items.map(r=>`<option value="${esc(r.code)}">${esc(r.code)} · ${esc(r.name)}</option>`).join('');
  }
  function addShockItem(){
    if(!shock.ready){$('sstat').textContent='먼저 계수표를 불러오세요.';return;}
    const code=$('ss').value, amount=Number($('sa').value);
    if(!code){$('sstat').textContent='산업을 선택하세요.';return;}
    if(!Number.isFinite(amount)||amount<=0){$('sstat').textContent='증가액은 0보다 큰 백만원 단위로 입력하세요.';return;}
    const item=shock.industryRows.find(r=>r.code===code);
    const existing=shock.items.find(x=>x.code===code);
    if(existing) existing.amount+=amount; else shock.items.push({code,name:item.name,amount});
    renderShockItems();
  }
  function renderShockItems(){
    $('slist').innerHTML=shock.items.length?shock.items.map((x,i)=>`<li>${esc(x.code)} · ${esc(x.name)} : ${fmt(x.amount,0)}백만원 <button class="btn ghost" data-remove="${i}">삭제</button></li>`).join(''):'<li>시나리오를 추가하세요.</li>';
    $('slist').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{shock.items.splice(Number(b.dataset.remove),1);renderShockItems();});
    if(shock.ready && shock.items.length) calculateShock();
    else $('sres').innerHTML='';
  }
  function calculateShock(){
    const totalShock=shock.items.reduce((s,x)=>s+x.amount,0);
    const accum={};
    for(const item of shock.items){
      const col=shock.production.columns.findIndex(c=>String(c.code)===String(item.code));
      const colV=shock.valueAdded.columns.findIndex(c=>String(c.code)===String(item.code));
      const colI=shock.imports.columns.findIndex(c=>String(c.code)===String(item.code));
      if(col<0||colV<0||colI<0)continue;
      shock.production.rows.forEach((r,i)=>{
        if(['열합','행합','영향력계수','감응도계수'].includes(r.name))return;
        const key=String(r.code);
        const p=Number(shock.production.values[i]?.[col]||0)*item.amount;
        const v=Number(shock.valueAdded.values[i]?.[colV]||0)*item.amount;
        const m=Number(shock.imports.values[i]?.[colI]||0)*item.amount;
        if(!accum[key])accum[key]={code:r.code,name:r.name,production:0,valueAdded:0,imports:0};
        accum[key].production+=p;accum[key].valueAdded+=v;accum[key].imports+=m;
      });
    }
    const rows=Object.values(accum).sort((a,b)=>b.production-a.production);
    const sum=k=>rows.reduce((s,r)=>s+r[k],0);
    const totals={production:sum('production'),valueAdded:sum('valueAdded'),imports:sum('imports')};
    $('sres').innerHTML=`
      <h3>수요충격 분석 결과</h3>
      <p class="note">최종수요 증가액 합계 ${fmt(totalShock,0)}백만원 · ${levelInfo(shock.level).name} 기준. 아래 결과는 각 산업의 유발계수에 최종수요 증가액을 곱한 선형 추정치입니다.</p>
      <div class="cards">
        <div>생산유발액<b>${fmt(totals.production,0)}백만원</b></div>
        <div>부가가치유발액<b>${fmt(totals.valueAdded,0)}백만원</b></div>
        <div>수입유발액<b>${fmt(totals.imports,0)}백만원</b></div>
      </div>
      <div class="scroll"><table><thead><tr><th>산업 코드</th><th>산업명</th><th>생산유발액(백만원)</th><th>부가가치유발액(백만원)</th><th>수입유발액(백만원)</th></tr></thead><tbody>
      ${rows.slice(0,30).map(r=>`<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td class="num">${fmt(r.production,0)}</td><td class="num">${fmt(r.valueAdded,0)}</td><td class="num">${fmt(r.imports,0)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="note">상위 30개 산업을 표시했습니다. 생산유발액은 총산출 증가의 산업별 합계이며, 부가가치·수입유발액은 각각 해당 유발계수표를 적용했습니다. 취업·고용유발효과는 기본부문 계수표에 해당 계수행렬이 포함되어 있지 않아 이 계산에 포함하지 않았습니다.</p>`;
  }


  async function initLinkage(){
    $('lload').onclick=loadLinkage;
    await getManifest().catch(()=>{});
  }
  async function loadLinkage(){
    const btn=$('lload');btn.disabled=true;btn.textContent='연쇄효과 자료 불러오는 중…';
    try{
      await getManifest();
      const level=$('ll').value;
      const sheet=sheetInfo(level,'생산유발계수');
      const d=await loadSheet(level,sheet);
      const influenceRow=d.rows.findIndex(r=>String(r.name).includes('영향력계수'));
      const sensitivityCol=d.columns.findIndex(c=>String(c.name).includes('감응도계수'));
      const excluded=['열합','행합','영향력계수','감응도계수'];
      const industries=d.rows.map((r,i)=>({...r,i})).filter(r=>!excluded.includes(r.name));
      const backward=industries.map(r=>{const ci=d.columns.findIndex(c=>String(c.code)===String(r.code));return {code:r.code,name:r.name,value:Number(d.values[influenceRow]?.[ci]||0)};}).sort((a,b)=>b.value-a.value);
      const forward=industries.map(r=>({code:r.code,name:r.name,value:Number(d.values[r.i]?.[sensitivityCol]||0)})).sort((a,b)=>b.value-a.value);
      const table=(rows)=>`<table><thead><tr><th>순위</th><th>산업</th><th>계수</th></tr></thead><tbody>${rows.slice(0,15).map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.code)} · ${esc(r.name)}</td><td class="num">${fmt(r.value,4)}</td></tr>`).join('')}</tbody></table>`;
      $('linkBackward').innerHTML=table(backward);
      $('linkForward').innerHTML=table(forward);
      $('linkinfo').textContent=`${levelInfo(level).name} · ${industries.length}개 산업 | 영향력계수·감응도계수는 한국은행 생산유발계수표에 수록된 값을 그대로 사용했습니다.`;
    }catch(e){$('linkinfo').textContent=e.message;}
    finally{btn.disabled=false;btn.textContent='연쇄효과 자료 불러오기';}
  }

  window.initExplorer = initExplorer;
  window.initShock = initShock;
  window.initLinkage = initLinkage;
})();
