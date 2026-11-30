import { vocabularyStorageKey, readVocabularyProgress, wordReviewQueue, recordWordReview } from './review.mjs';

export function showWords(root, lists, state, toast, reviewing=false) {
  const list=lists.find(item=>item.id===state.id) || lists[0];
  const el=id=>root.querySelector('#'+id);
  root.innerHTML='<div class="collection-heading"><h1>我的词汇表</h1><span>'+lists.length+' 张词表</span></div>';
  if (!list) {
    root.insertAdjacentHTML('beforeend','<div class="empty-state"><h2>从第一张词表开始</h2><p>导入一份含有单词和释义的文件，即可翻卡背词、看释义测拼写。</p></div>');
    return;
  }
  state.id=list.id;
  const key=vocabularyStorageKey(list.id);
  const progress=readVocabularyProgress(list.id);
  const roundKey=reviewing?'reviewRound':'round';
  const save=()=>{
    try { localStorage.setItem(key,JSON.stringify(progress)); localStorage.setItem('open-practice:last-words',list.id); }
    catch { toast('当前设备无法保存背词进度'); }
  };
  root.insertAdjacentHTML('beforeend','<div class="word-tools"><label>词汇表 <select id="deck"></select></label><span id="word-count"></span></div><div class="input-actions word-tabs"><button class="button" id="cards">背单词</button><button class="button" id="test">拼写测试</button></div><section class="question-card word-card" id="word-panel"></section>');
  for (const d of lists) el('deck').add(new Option(d.title,d.id));
  el('deck').value=list.id;
  el('deck').onchange=()=>{
    state.id=el('deck').value; state.mode='cards';
    try { localStorage.setItem('open-practice:last-words',state.id); } catch {}
    showWords(root,lists,state,toast);
  };
  const panel=el('word-panel');
  if (reviewing) {
    root.querySelector('h1').textContent='单词复习';
    root.querySelector('.collection-heading span').textContent=list.title;
    root.querySelector('.word-tools').hidden=true;
    root.querySelector('.word-tabs').hidden=true;
    root.insertAdjacentHTML('beforeend','<p class="input-actions"><a class="button secondary" href="#today">返回今日复习</a></p>');
    if (!progress.reviewRound || progress.reviewRound.index===progress.reviewRound.order.length) {
      const due=wordReviewQueue(list,progress).slice(0,12);
      if (!due.length) {
        panel.textContent='这张词表暂时没有待复习的单词。';
        return;
      }
      newRound(due);
    }
    test();
    return;
  }
  function refresh() {
    el('word-count').textContent=list.words.length+' 个词 · 已掌握 '+progress.known.length+' 个';
    for (const id of ['cards','test']) {
      el(id).className='button secondary';
      el(id).setAttribute('aria-pressed',String(state.mode===id));
    }
    if (state.mode==='test') test(); else card(false);
  }
  function card(flipped) {
    const i=progress.index, w=list.words[i];
    panel.innerHTML='<p class="small-note" id="position"></p><h2 id="term"></h2><div id="definition"></div><div class="input-actions" id="card-actions"></div>';
    el('position').textContent='单词 '+(i+1)+' / '+list.words.length+(progress.known.includes(i)?' · 已掌握':'');
    el('term').textContent=w.word;
    const actions=el('card-actions');
    function action(label,fn,primary=false) {
      const button=document.createElement('button'); button.className='button '+(primary?'primary':'secondary');
      button.textContent=label; button.onclick=fn; actions.append(button); return button;
    }
    if (!flipped) {
      action('查看释义',()=>card(true),true);
    } else {
      el('definition').textContent=w.meaning+(w.example?'\n'+w.example:'');
      for (const [label,known] of [['还要复习',false],['已掌握',true]]) {
        action(label,()=>{
          progress.known=progress.known.filter(n=>n!==i);
          if (known) progress.known.push(i);
          recordWordReview(progress,i,known);
          progress.index=(i+1)%list.words.length; save(); refresh();
        });
      }
    }
    action('上一词',()=>{progress.index=(i+list.words.length-1)%list.words.length;save();refresh();});
    action('下一词',()=>{progress.index=(i+1)%list.words.length;save();refresh();});
  }
  function newRound(indices) {
    const order=[...indices];
    for(let i=reviewing?0:order.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1)); [order[i],order[j]]=[order[j],order[i]];
    }
    progress[roundKey]={order,index:0,missed:[],last:null}; save();
  }
  function test() {
    if (!progress[roundKey]) newRound(list.words.map((_,i)=>i));
    const r=progress[roundKey], total=r.order.length;
    if (r.index===total) {
      panel.innerHTML='<p class="small-note">测试完成</p><h2 id="score"></h2><div class="input-actions"><button class="button primary" id="again">再测一轮</button><button class="button secondary" id="missed">重测错词</button></div>';
      el('score').textContent='答对 '+(total-r.missed.length)+' / '+total;
      el('again').hidden=reviewing;
      el('again').onclick=()=>{newRound(list.words.map((_,i)=>i)); test();};
      el('missed').hidden=!r.missed.length;
      el('missed').onclick=()=>{newRound(r.missed); test();};
      return;
    }
    const index=r.order[r.index], w=list.words[index];
    panel.innerHTML='<p class="small-note" id="position"></p><h2 id="meaning"></h2><form id="spelling"><label for="typed">写出对应的单词或短语</label><input id="typed" class="spell-input" required autocomplete="off" autocapitalize="none" spellcheck="false"><button class="button primary">核对拼写</button></form><p id="result" role="status"></p>';
    el('position').textContent=(reviewing?'单词复习 ':'拼写测试 ')+(r.index+1)+' / '+total;
    el('meaning').textContent=w.meaning;
    if (r.last!==null) {
      el('spelling').hidden=true;
      el('result').textContent=r.last.ok?'回答正确 · '+w.word:'你的答案：'+r.last.input+'　参考拼写：'+w.word;
      const next=document.createElement('button'); next.className='button primary';
      next.textContent=r.index===total-1?'查看成绩':'下一词';
      next.onclick=()=>{r.index++; r.last=null; save(); test();}; panel.append(next);
    } else el('spelling').onsubmit=e=>{
      e.preventDefault(); const input=el('typed').value.trim();
      if (!input) return;
      const norm=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
      const ok=norm(input)===norm(w.word);
      r.last={ok,input};
      if(!ok)r.missed.push(index);
      recordWordReview(progress,index,ok);
      save(); test();
    };
  }
  el('cards').onclick=()=>{state.mode='cards';refresh();};
  el('test').onclick=()=>{state.mode='test';refresh();};
  refresh();
}
