import { validateBank, validateCatalog } from './banks.mjs';
import { startPractice } from './app.js';
import { parseMaterial, openMaterialStore, allMaterials, saveMaterial } from './materials.mjs';

async function readJSON(path) {
  const response=await fetch(path);
  if (!response.ok) throw Error('无法读取 '+path);
  return response.json();
}
async function startLibrary(embedded) {
  const catalog=embedded?.catalog ?? await readJSON('./banks/catalog.json');
  validateCatalog(catalog);
  const quizzes=await Promise.all(catalog.map(async entry=>{
    const bank=embedded?.banks[entry.id] ?? await readJSON('./banks/'+entry.id+'.json');
    validateBank(bank);
    return {id:entry.id,title:entry.title,kind:'quiz',bank};
  }));
  const words=[{id:'starter',kind:'words',title:'入门词表示例',words:[
    {word:'recall',meaning:'回想；回忆起',example:'Try to recall the word before turning the card.'},
    {word:'compare',meaning:'比较；对照',example:'Compare your answer with the example.'},
    {word:'take notes',meaning:'记笔记',example:'I take notes when I read.'}
  ]}];
  const add=item=>(item.kind==='quiz'?quizzes:words).push(item);
  let db;
  try { db=await openMaterialStore(); (await allMaterials(db)).forEach(add); }
  catch { /* Built-in materials remain available when device storage is disabled. */ }
  const picker=document.getElementById('material-file'), dialog=document.getElementById('import-dialog');
  const message=document.getElementById('import-status');
  const openImport=()=>{
    picker.value=''; message.textContent=''; dialog.querySelector('[data-close]').textContent='关闭';
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open','');
  };
  dialog.querySelector('[data-close]').onclick=()=>dialog.close?dialog.close():dialog.removeAttribute('open');
  document.getElementById('open-import').onclick=openImport;
  const library=startPractice(quizzes,words,openImport);
  picker.onchange=async()=>{
    const f=picker.files[0]; if (!f) return;
    picker.disabled=true; message.textContent='正在识别文件…';
    try {
      if (f.size>16*1024*1024) throw Error('文件超过 16 MB，请拆分后导入');
      const raw=await new Promise((resolve,reject)=>{
        const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=()=>reject(Error('文件无法读取')); r.readAsText(f,'UTF-8');
      });
      const item=parseMaterial(raw,f.name);
      if (!db) throw Error('当前浏览器未开放本地存储，请用普通浏览窗口打开');
      const repeated=await saveMaterial(db,item);
      if (![...quizzes,...words].some(v=>v.id===item.id)) add(item);
      library.select(item);
      const count=item.kind==='quiz'?item.bank.questions.length+' 道题':item.words.length+' 个词';
      message.textContent=(repeated?'已在资料库中：':'已导入：')+item.title+' · '+count;
      dialog.querySelector('[data-close]').textContent='完成';
    } catch(e) { message.textContent='导入失败：'+e.message; }
    finally { picker.value=''; picker.disabled=false; }
  };
}
function startupError(e) { document.getElementById('main').textContent='学习资料加载失败：'+e.message; }
startLibrary(globalThis.openPracticeBundle).catch(startupError);
