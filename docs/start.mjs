import { connectBackup } from './backup.mjs';
import { createBankManager, createQuestionEditor, gradingChanged } from './bank-editor.mjs';
import { examStorageKey } from './exam.mjs';
import { validateBank, validateCatalog } from './banks.mjs';
import { readDocx } from './docx.mjs';
import { recognizeQuestions } from './question-import.mjs';
import { startPractice } from './app.js';
import { parseMaterial, openMaterialStore, allMaterials, saveMaterial, deleteMaterial } from './materials.mjs';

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
  const builtins=[...quizzes,...words];
  const add=item=>(item.kind==='quiz'?quizzes:words).push(item);
  let db;
  try { db=await openMaterialStore(); (await allMaterials(db)).forEach(add); }
  catch { /* Built-in materials remain available when device storage is disabled. */ }
  const picker=document.getElementById('material-file'), dialog=document.getElementById('import-dialog');
  const message=document.getElementById('import-status');
  const preview=document.getElementById('import-preview'), list=document.getElementById('recognized-list');
  const titleInput=document.getElementById('import-title-input');
  const paste=document.getElementById('paste-panel'), source=document.getElementById('question-text');
  const recognizeButton=document.getElementById('recognize-text');
  const saveButton=document.getElementById('save-recognized'), close=dialog.querySelector('[data-close]');
  let candidate=null, busy=false;
  const clearPreview=()=>{
    candidate=null;
    preview.hidden=true;
    list.replaceChildren();
  };
  function setBusy(value) {
    busy=value;
    for (const button of [picker,recognizeButton,saveButton,close]) button.disabled=value;
  }
  const openImport=()=>{
    clearPreview(); picker.value=''; message.textContent=''; close.textContent='关闭';
    source.value=''; titleInput.value=''; paste.open=false;
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open','');
  };
  close.onclick=()=>dialog.close?dialog.close():dialog.removeAttribute('open');
  dialog.addEventListener('cancel',event=>{if (busy) event.preventDefault();});
  document.getElementById('open-import').onclick=openImport;
  const editQuestion=createQuestionEditor();
  const manageBank=createBankManager({
    editQuestion,
    async save(item,bank,index) {
      if (!db) throw Error('当前浏览器无法访问本地题库');
      const updated={...item,title:bank.title,bank};
      if (index!==undefined) {
        const question=bank.questions[index];
        if (gradingChanged(item.bank.questions[index],question)) {
          updated.gradingEdits={...item.gradingEdits,[question.id]:Date.now()};
        }
      }
      let attempt;
      try { attempt=JSON.parse(localStorage.getItem(examStorageKey(item.id))); } catch {}
      if (attempt?.startedAt && item.examSnapshot?.startedAt!==attempt.startedAt) {
        updated.examSnapshot={startedAt:attempt.startedAt,bank:item.bank};
      }
      await saveMaterial(db,updated,item);
      quizzes[quizzes.indexOf(item)]=updated;
      library.refresh(updated);
      return updated;
    },
    async copy(item) {
      const title=item.title+'（副本）';
      await storeItem({kind:'quiz',title,bank:{...item.bank,title}},false);
    },
    async remove(item) {
      if (!db) throw Error('当前浏览器无法访问本地题库');
      await deleteMaterial(db,item.id);
      quizzes.splice(quizzes.indexOf(item),1);
      library.remove(item);
    }
  });
  const library=startPractice(quizzes,words,openImport,manageBank);
  connectBackup({
    db,builtins,
    readMaterials:()=>allMaterials(db),
    async refresh() {
      const imported=await allMaterials(db);
      quizzes.splice(0,quizzes.length);
      words.splice(0,words.length);
      [...builtins,...imported].forEach(add);
      const activeId=localStorage.getItem('open-practice:last-quiz');
      library.select(quizzes.find(item=>item.id===activeId) ?? quizzes[0]);
    }
  });
  async function storeItem(item,showImportStatus=true) {
    if (!db) throw Error('当前浏览器未开放本地存储，请用普通浏览窗口打开');
    const repeated=await saveMaterial(db,item);
    if (![...quizzes,...words].some(v=>v.id===item.id)) add(item);
    library.select(item);
    if (!showImportStatus) return;
    clearPreview();
    const count=item.kind==='quiz'?item.bank.questions.length+' 道题':item.words.length+' 个词';
    message.textContent=(repeated?'已在资料库中：':'已导入：')+item.title+' · '+count;
    close.textContent='完成';
  }
  function showPreview(result,raw,title) {
    candidate=parseMaterial(JSON.stringify({title,questions:result.questions}),'题库.json').bank;
    source.value=raw;
    titleInput.value=title.slice(0,120);
    paste.open=false;
    preview.hidden=false;
    renderPreview(result.unassigned);
  }
  function renderPreview(unassigned) {
    const names={choice:'单选',judgment:'判断',fill:'填空',subjective:'主观'};
    const count=candidate.questions.filter(question=>question.ungraded).length;
    message.textContent='识别出 '+candidate.questions.length+' 道题'+(count?'，其中 '+count+' 道需要核对':'')+
      (unassigned?'。有未归入题目的原文可在编辑区核对':'')+'。';
    list.replaceChildren();
    for (const [index,question] of candidate.questions.entries()) {
      const row=document.createElement('li');
      const heading=document.createElement('strong');
      heading.textContent=question.no+'. '+names[question.type]+(question.ungraded?' · 待核对':'');
      const stem=document.createElement('p');
      stem.textContent=question.stem;
      row.append(heading,stem);
      if (question.options?.length) {
        const options=document.createElement('p');
        options.textContent=question.options.map((option,i)=>String.fromCharCode(65+i)+'. '+option).join('\n');
        row.append(options);
      }
      const answer=document.createElement('p');
      const value=question.options?question.options[question.answer]:
        Array.isArray(question.answer)?question.answer.map(blank=>
          Array.isArray(blank)?blank.join(' 或 '):blank?.accepted?.join(' 或 ') ?? blank ?? '待核对').join('；'):question.answer;
      answer.textContent=value?'识别答案：'+value:(question.answerNote?'原文答案：'+question.answerNote:'待核对答案');
      const edit=document.createElement('button');
      edit.type='button';
      edit.className='button secondary';
      edit.textContent='编辑第 '+question.no+' 题';
      edit.onclick=()=>editQuestion(candidate,index,updated=>{
        candidate.questions[index]=updated;
        renderPreview(unassigned);
      });
      row.append(answer,edit);
      list.append(row);
    }
  }
  function detectRaw(raw,title) {
    const normalized=raw.split(/\r\n?|\n/).map(line=>line.replace(/^#{1,6}[ 	]+/,'')).join('\n');
    const result=recognizeQuestions(normalized);
    if (!result) throw Error('未找到编号题目。可在原文中用「1.」标记题目开头，再试一次');
    showPreview(result,raw,title);
  }
  recognizeButton.onclick=()=>{
    clearPreview();
    try {
      if (source.value.length>2*1024*1024) throw Error('粘贴内容过长，请拆分后导入');
      detectRaw(source.value,titleInput.value.trim() || '我的题库');
    } catch(error) { message.textContent='识别失败：'+error.message; }
  };
  document.getElementById('edit-original').onclick=()=>{
    paste.open=true;
    source.focus();
  };
  source.oninput=()=>{
    if (!candidate) return;
    clearPreview();
    message.textContent='原文已编辑，点「识别题目」更新预览。';
  };
  saveButton.onclick=async()=>{
    if (!candidate || busy) return;
    const title=titleInput.value.trim();
    if (!title) { message.textContent='请填写题库名称'; titleInput.focus(); return; }
    setBusy(true);
    try {
      const bank={...candidate,title,papers:[{...candidate.papers[0],title}]};
      await storeItem({kind:'quiz',title,bank});
    } catch(error) { message.textContent='保存失败：'+error.message; }
    finally { setBusy(false); }
  };
  picker.onchange=async()=>{
    const file=picker.files[0]; if (!file || busy) return;
    clearPreview(); source.value=''; paste.open=false;
    setBusy(true); message.textContent='正在识别文件…';
    try {
      if (file.size>16*1024*1024) throw Error('文件超过 16 MB，请拆分后导入');
      const title=file.name.replace(/\.[^./]+$/,'') || '我的题库';
      const docx=/\.docx$/i.test(file.name);
      if (/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) {
        throw Error('目前可直接读取 Word 和文本。请粘贴 PDF 中选取的文字，或上传 Word 原件');
      }
      const raw=docx ? await readDocx(file) : await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(Error('文件无法读取'));
        reader.readAsText(file,'UTF-8');
      });
      if (docx || /\.md$/i.test(file.name)) detectRaw(raw,title);
      else if (/\.txt$/i.test(file.name) && !/^[{\[]/.test(raw.trim())) {
        const result=recognizeQuestions(raw);
        if (result) showPreview(result,raw,title);
        else await storeItem(parseMaterial(raw,file.name));
      } else await storeItem(parseMaterial(raw,file.name));
    } catch(error) { message.textContent='导入失败：'+error.message; }
    finally { picker.value=''; setBusy(false); }
  };
}
function startupError(e) { document.getElementById('main').textContent='学习资料加载失败：'+e.message; }
startLibrary(globalThis.openPracticeBundle).catch(startupError);
