// NOTE: this file is intentionally simple and dependency-free.
(function(){
  const DATA_PATH = 'data/characters.json';
  const STORAGE_HISTORY = 'gacha_history';
  const STORAGE_COLLECTION = 'gacha_collection';
  const UNLOCK_PULLS = 10; // 10回引いたら10連解放

  let characters = [];

  const el = id=>document.getElementById(id);
  const THEME_KEY = 'gacha_theme';

  const state = {
    history: JSON.parse(localStorage.getItem(STORAGE_HISTORY) || '[]'),
    collection: JSON.parse(localStorage.getItem(STORAGE_COLLECTION) || '{}')
  };

  let completeShown = false;

  function escapeHtml(str){
    return String(str)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;')
      .replace(/'/g,'&#39;');
  }

  function textToHtml(s){
    if(s==null) return '';
    // convert literal "\\n" sequences to actual newlines
    s = String(s).replace(/\\n/g,'\n');
    // split at first newline - text after newline becomes subtext with smaller styling
    const parts = s.split('\n');
    const head = escapeHtml(parts[0]||'');
    if(parts.length>1){
      const rest = parts.slice(1).map(escapeHtml).join('<br>');
      return head + '<br><span class="subtext">' + rest + '</span>';
    }
    return head;
  }

  function saveState(){
    localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history));
    localStorage.setItem(STORAGE_COLLECTION, JSON.stringify(state.collection));
  }

  function loadData(){
    // Use JS-included data (works with file://). Do not fetch JSON.
    if(window && window._gacha_characters && Array.isArray(window._gacha_characters)){
      characters = window._gacha_characters;
      renderAll();
      return Promise.resolve();
    }
    return Promise.reject(new Error('characters.js not found'));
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
    const ri = el('result-img'); ri.innerHTML = '';
    if(item.img){
      const im = document.createElement('img'); im.src = item.img; im.alt = item.name;
      ri.appendChild(im);
    } else {
      ri.textContent = '?';
    }
    // show name/rarity (allow \n in text)
    el('result-name').innerHTML = textToHtml(item.name);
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
        if(c.img){
          const im = document.createElement('img'); im.src = c.img; im.alt = c.name;
          thumb.appendChild(im);
        } else {
          thumb.textContent = c.name.slice(0,2);
        }
      } else {
        thumb.textContent = '?';
      }
      const name = document.createElement('div'); name.className = 'card-name';
      name.innerHTML = textToHtml(c.name);
      const rarity = document.createElement('div'); rarity.className='rarity'; rarity.textContent = c.rarity;
      card.appendChild(thumb); card.appendChild(name); card.appendChild(rarity);
      grid.appendChild(card);
    }
    if(characters.length && characters.every(c=>state.collection[c.id] && state.collection[c.id].obtained)){
      const bonusCard = document.createElement('button');
      bonusCard.type = 'button';
      bonusCard.className = 'card bonus-card';
      bonusCard.setAttribute('aria-haspopup', 'dialog');
      bonusCard.innerHTML = '<span class="thumb">🎁</span><span class="card-name">おまけ</span>';
      bonusCard.addEventListener('click', ()=>el('bonus-modal').showModal());
      grid.appendChild(bonusCard);
    }
  }

  function renderProgress(){
    const total = characters.length;
    const obtained = characters.filter(c=>state.collection[c.id] && state.collection[c.id].obtained).length;
    const pct = total? Math.round((obtained/total)*1000)/10 : 0;
    el('progress-text').textContent = pct + '%';
    el('progress-bar').style.width = pct + '%';
    if(pct >= 100 && !completeShown){
      completeShown = true;
      showToast('🎊 コンプリートおめでとう', {type:'success', duration:5000});
    }
  }
  // toast (reusable top-right transient messages)
  function showToast(message, opts){
    opts = opts || {};
    const duration = typeof opts.duration === 'number' ? opts.duration : 4000;
    const type = opts.type || 'info';
    let container = document.querySelector('.toast-container');
    if(!container){
      container = document.createElement('div'); container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const t = document.createElement('div'); t.className = 'toast toast-' + type;
    t.innerHTML = '<div class="toast-message">'+ escapeHtml(message) +'</div>' + (opts.dismiss? '<button class="toast-close">×</button>': '');
    container.appendChild(t);
    // trigger CSS enter transition
    // force reflow then add show class
    void t.offsetWidth;
    t.classList.add('toast-show');

    function removeToast(el){
      if(!el) return;
      el.classList.remove('toast-show');
      // remove after transition
      el.addEventListener('transitionend', function cb(){ if(el && el.parentNode) el.parentNode.removeChild(el); el.removeEventListener('transitionend', cb); });
    }

    // allow click to dismiss
    t.addEventListener('click', ()=>{ removeToast(t); });
    if(opts.dismiss){
      const btn = t.querySelector('.toast-close');
      if(btn) btn.addEventListener('click', (e)=>{ e.stopPropagation(); removeToast(t); });
    }
    // auto remove after duration
    setTimeout(()=>{ removeToast(t); }, duration);
    return t;
  }

  function resetAll(){
    if(!confirm('図鑑と履歴をリセットしますか？')) return;
    state.history = []; state.collection = {};
    saveState(); renderAll();
    completeShown = false;
  }

  function renderAll(){ renderHistory(); renderLibrary(); renderProgress(); }

  // Tab handling
  // init
  document.addEventListener('DOMContentLoaded', ()=>{
    // theme init
    const savedTheme = localStorage.getItem(THEME_KEY);
    if(savedTheme === 'dark') document.body.setAttribute('data-theme','dark');
    const themeBtn = el('theme-toggle');
    if(themeBtn){
      themeBtn.addEventListener('click', ()=>{
        const isDark = document.body.getAttribute('data-theme') === 'dark';
        if(isDark){
          document.body.removeAttribute('data-theme');
          localStorage.removeItem(THEME_KEY);
          themeBtn.setAttribute('aria-pressed','false');
          themeBtn.textContent = '🌙';
        } else {
          document.body.setAttribute('data-theme','dark');
          localStorage.setItem(THEME_KEY,'dark');
          themeBtn.setAttribute('aria-pressed','true');
          themeBtn.textContent = '☀️';
        }
      });
      // reflect initial state
      if(document.body.getAttribute('data-theme') === 'dark'){ themeBtn.setAttribute('aria-pressed','true'); themeBtn.textContent='☀️'; }
    }
    el('draw-btn').disabled = true;
    el('draw-btn').addEventListener('click', ()=>doDraw());
    el('reset-btn').addEventListener('click', resetAll);
    el('bonus-modal-close').addEventListener('click', ()=>el('bonus-modal').close());
    loadData().then(()=>{ el('draw-btn').disabled = false; }).catch(e=>{ console.error(e); alert('characters.js の読み込みに失敗しました。'); });
  });

})();
