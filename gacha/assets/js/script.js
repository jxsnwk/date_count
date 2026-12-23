// このファイルは依存ライブラリを使わず、ガチャ画面全体の状態管理と描画を担当する。
(function(){
  const DATA_PATH = 'data/characters.json';
  const STORAGE_HISTORY = 'gacha_history';
  const STORAGE_COLLECTION = 'gacha_collection';
  const UNLOCK_PULLS = 10; // 将来の機能で「10回引いたら10連解放」を判定するための回数。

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
    // キャラクター名に含まれるリテラルの "\\n" を改行として扱う。
    s = String(s).replace(/\\n/g,'\n');
    // 最初の改行を境に本文と小さい補助テキストへ分け、改行後を控えめなスタイルで表示する。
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
    // JSONではなくJSデータを読み込む。file://で開いても動作する方式である。
    if(window && window._gacha_characters && Array.isArray(window._gacha_characters)){
      characters = window._gacha_characters;
      renderAll();
      return Promise.resolve();
    }
    return Promise.reject(new Error('characters.js not found'));
  }

  function pickWeighted(){
    // キャラクターごとのweightを重みとして合計し、重みに比例したランダム抽選を行う。
    const total = characters.reduce((s,c)=>s+(c.weight||1),0);
    let r = Math.random()*total;
    for(const c of characters){
      r -= (c.weight||1);
      if(r<=0) return c;
    }
    return characters[characters.length-1];
  }

  function doDraw(){
    // ガチャを1回引き、履歴と図鑑コレクションへ記録した後、各表示領域を再描画する。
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
    // ガチャ結果の画像と、名前・レアリティを表示領域へ反映する。
    const ri = el('result-img'); ri.innerHTML = '';
    if(item.img){
      const im = document.createElement('img'); im.src = item.img; im.alt = item.name;
      ri.appendChild(im);
    } else {
      ri.textContent = '?';
    }
    // 改行を含む名前も小さい補助テキストとして表示できるようにする。
    el('result-name').innerHTML = textToHtml(item.name);
    el('result-rarity').textContent = item.rarity;
  }

  function renderHistory(){
    // ガチャ履歴の先頭から、取得日時・レアリティ・キャラクター名をリスト表示する。
    const ul = el('history-list'); ul.innerHTML='';
    for(const h of state.history){
      const li = document.createElement('li');
      const d = new Date(h.timestamp).toLocaleString();
      li.textContent = `${d} — [${h.rarity}] ${h.name}`;
      ul.appendChild(li);
    }
  }

  function renderLibrary(){
    // キャラクターごとの図鑑カードを生成し、未取得は「?」として表示する。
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
      // 全キャラクターを取得済みの場合だけ、図鑑カードの末尾におまけボタンを追加する。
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
    // キャラクター配列とコレクションを照合し、小数点以下1桁までのコンプリート率を算出する。
    const total = characters.length;
    const obtained = characters.filter(c=>state.collection[c.id] && state.collection[c.id].obtained).length;
    const pct = total? Math.round((obtained/total)*1000)/10 : 0;
    el('progress-text').textContent = pct + '%';
    el('progress-bar').style.width = pct + '%';
    if(pct >= 100 && !completeShown){
      // 初回コンプリート時だけ成功通知を表示し、再描画で通知が繰り返されないよう制御する。
      completeShown = true;
      showToast('🎊 コンプリートおめでとう', {type:'success', duration:5000});
    }
  }
  // 画面右上へ表示し、一定時間後またはクリック時に消える再利用可能な通知を生成する。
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
    // 表示クラスを付ける前にレイアウトを確定させ、CSSの出現アニメーションを確実に開始する。
    void t.offsetWidth;
    t.classList.add('toast-show');

    function removeToast(el){
      if(!el) return;
      el.classList.remove('toast-show');
      // 出現時と逆の遷移が終わったタイミングで要素をDOMから削除する。
      el.addEventListener('transitionend', function cb(){ if(el && el.parentNode) el.parentNode.removeChild(el); el.removeEventListener('transitionend', cb); });
    }

    // 通知本体をクリックすると、すぐに閉じることができる。
    t.addEventListener('click', ()=>{ removeToast(t); });
    if(opts.dismiss){
      const btn = t.querySelector('.toast-close');
      if(btn) btn.addEventListener('click', (e)=>{ e.stopPropagation(); removeToast(t); });
    }
    // 指定された表示時間が経過したら、自動的に通知を削除する。
    setTimeout(()=>{ removeToast(t); }, duration);
    return t;
  }

  function resetAll(){
    // ユーザー確認後に履歴・コレクションを初期化し、画面をリセット後の状態へ再描画する。
    if(!confirm('図鑑と履歴をリセットしますか？')) return;
    state.history = []; state.collection = {};
    saveState(); renderAll();
    completeShown = false;
  }

  function renderAll(){ renderHistory(); renderLibrary(); renderProgress(); }

  // 短時間に連続して演出が発生しないよう、次に演出を許可する時刻を保持する。
  let bonusCelebrationNextAt = 0;

  // おまけモーダルの演出候補。
  // probabilityは全体に占める確率、emojiはパーティクルの絵文字、
  // countは生成する粒子数、sizeは粒子のサイズを表す。
  const BONUS_CELEBRATIONS = [
    {probability:0.01, emoji:'🦈', count:10, size:22},
    {probability:0.03, emoji:'🎁', count:10, size:18},
    {probability:0.03, emoji:'🍪', count:10, size:18},
    {
      probability:0.93,
      emoji:'❄',
      count:20,
      size:16,
      colors:['#ffffff', '#bde9ff', '#e9faff']
    }
  ];

  function celebrateBonusModal(event){
    // モーダルが開いている間のクリック位置へ、確率に応じたパーティクル演出を発生させる。
    const modal = el('bonus-modal');
    // モーダルを閉じた後やタブが非表示の間は演出を実行しない。
    if(!modal.open || document.hidden) return;
    // Party.jsが未読み込みの場合と、ユーザーが動きを抑制している場合は演出しない。
    if(!window.party || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // 同時に大量のエフェクトが作られることを防ぐため、400ミリ秒以内の連続発火を無視する。
    const now = Date.now();
    if(now < bonusCelebrationNextAt) return;
    bonusCelebrationNextAt = now + 400;

    // Party.jsが使うページ座標で、クリック位置からパーティクルを発生させる。
    const origin = {x:event.pageX, y:event.pageY};

    // 配列を先頭から確認し、確率を累積した範囲内にランダム値が入った項目を選ぶ。
    let cumulativeProbability = 0;
    let selectedCelebration = BONUS_CELEBRATIONS[BONUS_CELEBRATIONS.length - 1];
    const roll = Math.random();

    for(const celebration of BONUS_CELEBRATIONS){
      cumulativeProbability += celebration.probability;
      if(roll < cumulativeProbability){
        selectedCelebration = celebration;
        break;
      }
    }

    // 選択された項目を共通のParty.jsオプションへ変換する。
    const celebrationOptions = {
      count: selectedCelebration.count,
      shapes: [{type:'text', text:selectedCelebration.emoji}],
      size: selectedCelebration.size
    };

    // 雪だけに指定した配色など、項目固有のオプションがあれば追加する。
    if(selectedCelebration.colors){
      celebrationOptions.colors = selectedCelebration.colors;
    }

    window.party.confetti(origin, celebrationOptions);
  }

  // ページ読み込み後、テーマ・ガチャ・リセット・おまけモーダルの初期設定を行う。
  document.addEventListener('DOMContentLoaded', ()=>{
    // 保存済みテーマを復元し、ボタンの表示アイコンとアクセシビリティ状態も同期する。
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
      // 現在のdata-theme属性から、ページ読み込み直後のボタン表示を同期する。
      if(document.body.getAttribute('data-theme') === 'dark'){ themeBtn.setAttribute('aria-pressed','true'); themeBtn.textContent='☀️'; }
    }
    el('draw-btn').disabled = true;
    el('draw-btn').addEventListener('click', ()=>doDraw());
    el('reset-btn').addEventListener('click', resetAll);
    el('bonus-modal-close').addEventListener('click', ()=>el('bonus-modal').close());
    el('bonus-modal').addEventListener('click', celebrateBonusModal);
    loadData().then(()=>{ el('draw-btn').disabled = false; }).catch(e=>{ console.error(e); alert('characters.js の読み込みに失敗しました。'); });
  });

})();
