import { validateBank } from './banks.mjs';
import { blankAnswers } from './core.mjs';

const questionTypes = {
  choice:'单选题', judgment:'判断题', fill:'填空题', subjective:'主观题',
  blanks:'程序填空', output:'输出题', design:'综合编程'
};

function editorButton(label, primary=false) {
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.className='button '+(primary?'primary':'secondary');
  return button;
}

function editorField(parent, label, value, rows=0, required=false) {
  const field=document.createElement('label');
  field.className='file-field';
  const control=document.createElement(rows?'textarea':'input');
  if (rows) control.rows=rows;
  control.value=value ?? '';
  control.required=required;
  field.append(label,control);
  parent.append(field);
  return control;
}

export function gradingChanged(before, after) {
  return ['answer','options','accepted','rubric','ungraded'].some(key=>
    JSON.stringify(before[key])!==JSON.stringify(after[key]));
}

export function createQuestionEditor() {
  const dialog=document.getElementById('question-editor');
  const form=dialog.querySelector('form');
  const fields=dialog.querySelector('.editor-fields');
  const status=dialog.querySelector('[role="status"]');
  const save=form.querySelector('[type="submit"]');
  const cancel=form.querySelector('[data-cancel-editor]');
  cancel.onclick=()=>dialog.close();
  dialog.addEventListener('cancel',event=>{ if (save.disabled) event.preventDefault(); });

  return function editQuestion(bank,index,commit) {
    const original=bank.questions[index];
    dialog.querySelector('h2').textContent='编辑第 '+original.no+' 题';
    fields.replaceChildren();
    status.textContent='';
    const type=document.createElement('p');
    type.textContent=questionTypes[original.type];
    fields.append(type);
    const title=editorField(fields,'题目标题',original.title,0,true);
    const stem=editorField(fields,'题干',original.stem,4,true);
    const code=(original.code!=null || original.type==='blanks')?
      editorField(fields,'题目代码',original.code,5):null;
    const isChoice=['choice','judgment'].includes(original.type);
    const isFill=['fill','blanks'].includes(original.type);
    const isDesign=original.type==='design';
    const options=[];
    const blanks=[];
    let answer, ungraded, accepted;
    if (isChoice) {
      for (const [i,option] of original.options.entries()) {
        options.push(editorField(fields,'选项 '+String.fromCharCode(65+i),option,2,true));
      }
      const label=document.createElement('label');
      label.className='file-field';
      answer=document.createElement('select');
      answer.add(new Option('待核对（暂不判分）',''));
      options.forEach((_,i)=>answer.add(new Option('选项 '+String.fromCharCode(65+i),String(i))));
      answer.value=original.ungraded?'':String(original.answer);
      label.append('正确选项',answer);
      fields.append(label);
    } else if (isFill) {
      original.answer.forEach((blank,i)=>{
        const values=blank==null?[]:blankAnswers(blank);
        blanks.push(editorField(fields,'第 '+(i+1)+' 空（等价答案每行一条）',values.join('\n'),2));
      });
    } else {
      answer=editorField(fields,isDesign?'参考实现':'参考答案',isDesign?original.reference:original.answer,4,isDesign);
      if (!isDesign) {
        accepted=editorField(fields,'等价答案（每行一条，可留空）',original.accepted?.join('\n'),2);
        if (original.type==='output') {
          const label=document.createElement('label');
          ungraded=document.createElement('input');
          ungraded.type='checkbox';
          ungraded.checked=!!original.ungraded;
          label.append(ungraded,' 答案待核对（暂不判分）');
          fields.append(label);
        }
      }
    }
    if (original.answerNote) {
      const note=document.createElement('p');
      note.textContent='原文答案：'+original.answerNote;
      fields.append(note);
    }
    const explanations=original.explanation.map((part,i)=>
      editorField(fields,original.explanation.length===1?'解析':'解析 '+(i+1)+(part.title?' · '+part.title:''),part.text,3,true));
    const lines=value=>value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    form.onsubmit=async event=>{
      event.preventDefault();
      if (save.disabled) return;
      const updated={...original,title:title.value.trim(),stem:stem.value.trim(),
        explanation:original.explanation.map((part,i)=>({...part,text:explanations[i].value}))};
      if (code) updated.code=code.value;
      let pending=!!original.ungraded;
      if (isChoice) {
        updated.options=options.map(option=>option.value);
        pending=answer.value==='';
        updated.answer=pending?(original.ungraded?original.answer:null):Number(answer.value);
      } else if (isFill) {
        updated.answer=blanks.map((input,i)=>{
          const previous=original.answer[i], values=previous==null?[]:blankAnswers(previous);
          if (input.value===values.join('\n')) return previous;
          const revised=lines(input.value);
          if (!revised.length && original.type==='fill') return null;
          if (previous?.rubric) return {...previous,accepted:revised};
          return revised.length>1?revised:revised[0] ?? '';
        });
        if (original.type==='fill') pending=updated.answer.includes(null);
      } else if (isDesign) updated.reference=answer.value;
      else {
        updated.answer=answer.value;
        if (accepted.value!==(original.accepted?.join('\n') ?? '')) updated.accepted=lines(accepted.value);
        pending=ungraded?ungraded.checked:!answer.value.trim();
      }
      if (pending) updated.ungraded=true;
      else {
        if (original.ungraded) {
          delete updated.issue;
          delete updated.answerNote;
        }
        if (updated.ungraded) delete updated.ungraded;
      }
      save.disabled=cancel.disabled=true;
      try {
        const questions=[...bank.questions];
        questions[index]=updated;
        validateBank({...bank,questions});
        await commit(updated);
        dialog.close();
      } catch(error) { status.textContent=error.message; }
      finally { save.disabled=cancel.disabled=false; }
    };
    dialog.showModal();
  };
}

export function downloadStudyJson(value, filename) {
  const json=JSON.stringify(value,null,2);
  if (window.OfflineFiles?.exportJson) {
    OfflineFiles.exportJson(json,filename);
    return;
  }
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function createBankManager({editQuestion, save, copy, remove}) {
  const dialog=document.getElementById('bank-manager');
  const form=dialog.querySelector('form');
  const title=form.elements.title;
  const status=dialog.querySelector('[role="status"]');
  const search=dialog.querySelector('[type="search"]');
  const list=dialog.querySelector('.manager-questions');
  const commands=dialog.querySelector('.manager-actions');
  const submit=form.querySelector('[type="submit"]');
  const close=dialog.querySelector('[data-close-manager]');
  let busy=false;
  close.onclick=()=>dialog.close();
  dialog.addEventListener('cancel',event=>{ if (busy) event.preventDefault(); });

  return function manageBank(item) {
    let current=item;
    const editable=item.id.startsWith('import:quiz:');
    title.value=item.title;
    form.hidden=!editable;
    search.value='';
    status.textContent='';
    dialog.querySelector('#manager-info').textContent=item.title+' · '+item.bank.questions.length+' 道题';
    const run=async action=>{
      if (busy) return;
      busy=true;
      status.textContent='';
      try { await action(); }
      catch(error) { status.textContent=error.message; }
      finally { busy=false; }
    };
    function showQuestions() {
      const query=search.value.trim().toLowerCase();
      list.replaceChildren();
      current.bank.questions.forEach((question,index)=>{
        if (query && ![question.no,question.title,question.stem].some(value=>String(value).toLowerCase().includes(query))) return;
        const row=document.createElement('li');
        const label=document.createElement('span');
        label.textContent=question.no+'. '+question.title;
        row.append(label);
        if (editable) {
          const button=editorButton('编辑');
          button.setAttribute('aria-label','编辑第 '+question.no+' 题');
          button.onclick=()=>{
            if (busy) return;
            editQuestion(current.bank,index,async updated=>{
              const questions=[...current.bank.questions];
              questions[index]=updated;
              current=await save(current,{...current.bank,questions},index);
              showQuestions();
              list.querySelector('[data-question="'+index+'"]')?.focus();
              status.textContent='第 '+updated.no+' 题已保存';
            });
          };
          button.dataset.question=index;
          row.append(button);
        }
        list.append(row);
      });
      if (!list.children.length) {
        const empty=document.createElement('li');
        empty.textContent='没有找到匹配的题目';
        list.append(empty);
      }
    }
    search.oninput=showQuestions;
    form.onsubmit=event=>{
      event.preventDefault();
      run(async()=>{
        const name=title.value.trim();
        if (!name) throw Error('请填写题库名称');
        const papers=current.bank.papers.map(paper=>
          paper.id==='source' && paper.title===current.title?{...paper,title:name}:paper);
        current=await save(current,{...current.bank,title:name,papers});
        dialog.querySelector('#manager-info').textContent=current.title+' · '+current.bank.questions.length+' 道题';
        status.textContent='题库名称已保存';
      });
    };
    const exportButton=editorButton('导出题库 JSON');
    exportButton.onclick=()=>{
      const name=current.title.replace(/[\u0000-\u001f<>:"/\\|?*]/g,'_').slice(0,100);
      downloadStudyJson(current.bank,name+'.json');
    };
    const action=editorButton(editable?'删除题库':'复制为可编辑题库');
    action.classList.toggle('danger',editable);
    action.onclick=()=>run(async()=>{
      if (editable) {
        if (!window.confirm('删除「'+current.title+'」？此设备上的作答、错题、收藏和考试记录也会清除。')) return;
        await remove(current);
        dialog.close();
      } else {
        await copy(current);
        dialog.close();
      }
    });
    commands.replaceChildren(exportButton,action);
    showQuestions();
    dialog.showModal();
  };
}
