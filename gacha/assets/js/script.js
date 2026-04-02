// NOTE: this file is intentionally simple and dependency-free.
(function(){
  const DATA_PATH = 'data/characters.json';
  const STORAGE_HISTORY = 'gacha_history';
  const STORAGE_COLLECTION = 'gacha_collection';
  const UNLOCK_PULLS = 10; // 10回引いたら10連解放

  let characters = [];

  const el = id=>document.getElementById(id);

  const state = {
    history: JSON.parse(localStorage.getItem(STORAGE_HISTORY) || '[]'),
    collection: JSON.parse(localStorage.getItem(STORAGE_COLLECTION) || '{}')
  };

  function saveState(){
    localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history));
    localStorage.setItem(STORAGE_COLLECTION, JSON.stringify(state.collection));
  }

  function loadData(){
    // Prefer JS-included data when available (works with file://). Otherwise fetch JSON.
    if(window && window._gacha_characters && Array.isArray(window._gacha_characters)){
      characters = window._gacha_characters;
      renderAll();
      return Promise.resolve();
    }
    return fetch(DATA_PATH)
      .then(r=>{
        if(!r.ok) throw new Error('network response not ok');
        return r.json();
      })
      .then(d=>{ characters = d; renderAll(); });
  }

  function pickWeighted(){
    const total = characters.reduce((s,c)=>s+(c.weight||1),0);
    let r = Math.random()*total;
    for(const c of characters){
      r -= (c.weight||1);
      if(r<=0) return c;
    }
    return characters[characters.length-1];
  }

  function doDraw(){
    if(!characters || characters.length===0){ alert('キャラデータが読み込まれていません。'); return; }
    const picked = pickWeighted();
    if(!picked){ alert('キャラを選択できませんでした。'); return; }
    const now = Date.now();
    state.history.unshift({id:picked.id,name:picked.name,rarity:picked.rarity,timestamp:now});
    if(!state.collection[picked.id]) state.collection[picked.id] = {obtained:true,firstObtainedAt:now};
    saveState();
    renderResult(picked);
    renderHistory();
    renderProgress();
    renderLibrary();
  }

  function renderResult(item){
    el('result-img').textContent = item.img? '': '?';
    // show name/rarity
    el('result-name').textContent = item.name;
    el('result-rarity').textContent = item.rarity;
  }

  function renderHistory(){
    const ul = el('history-list'); ul.innerHTML='';
    for(const h of state.history){
      const li = document.createElement('li');
      const d = new Date(h.timestamp).toLocaleString();
      li.textContent = `${d} — [${h.rarity}] ${h.name}`;
      ul.appendChild(li);
    }
  }

  function renderLibrary(){
    const grid = el('library-grid'); grid.innerHTML='';
    for(const c of characters){
      const card = document.createElement('div'); card.className='card';
      const thumb = document.createElement('div'); thumb.className='thumb';
      if(state.collection[c.id] && state.collection[c.id].obtained){
        thumb.textContent = '';
        // if images available, we could create img element; for now show name initials
        thumb.textContent = c.name.slice(0,2);
      } else {
        thumb.textContent = '?';
      }
      const name = document.createElement('div'); name.textContent = c.name;
      const rarity = document.createElement('div'); rarity.className='rarity'; rarity.textContent = c.rarity;
      card.appendChild(thumb); card.appendChild(name); card.appendChild(rarity);
      grid.appendChild(card);
    }
  }

  function renderProgress(){
    const total = characters.length;
    const obtained = Object.keys(state.collection).filter(id=>state.collection[id].obtained).length;
    const pct = total? Math.round((obtained/total)*1000)/10 : 0;
    el('progress-text').textContent = pct + '%';
    el('progress-bar').style.width = pct + '%';
  }

  function resetAll(){
    if(!confirm('図鑑と履歴をリセットしますか？')) return;
    state.history = []; state.collection = {};
    saveState(); renderAll();
  }

  function renderAll(){ renderHistory(); renderLibrary(); renderProgress(); }

  // Tab handling
  // init
  document.addEventListener('DOMContentLoaded', ()=>{
    el('draw-btn').disabled = true;
    el('draw-btn').addEventListener('click', ()=>doDraw());
    el('reset-btn').addEventListener('click', resetAll);
    loadData().then(()=>{ el('draw-btn').disabled = false; }).catch(e=>{ console.error(e); alert('characters.json の読み込みに失敗しました。'); });
  });

})();
