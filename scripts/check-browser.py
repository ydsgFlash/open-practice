from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json
import io
import zipfile
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root/'docs'))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'),args=['--no-sandbox'])
 for url in [f'http://127.0.0.1:{server.server_port}/',(root/'OpenPractice-Offline.html').as_uri()]:
  ctx=browser.new_context(viewport={'width':390,'height':844});page=ctx.new_page();page.set_default_timeout(6000)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(url);expect(page.locator('h1')).to_have_text('我的题库')
  assert page.locator('a[href^="#topic"]').count()==0
  assert page.locator('[data-bank]').count() >= 1
  def upload(name,data,expected):
   page.locator('#open-import').click()
   page.locator('#material-file').set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':data.encode()})
   expect(page.locator('#import-status')).to_contain_text(expected)
   page.locator('[data-close]').click()
  q={'title':'期末复习','questions':[{'type':'choice','stem':'1+1=?','options':['1','2'],'answer':1,'explanation':'一加一等于二。'},{'type':'judgment','stem':'真的吗？','options':['正确','错误'],'answer':0,'explanation':'正确。'}]}
  upload('example.json',json.dumps(q),'2 道题')
  upload('example.json',json.dumps(q),'已在资料库中')
  upload('bad.json','{"answers":{}}','管理进度')
  page.locator('.paper-card').filter(has_text='期末复习').get_by_role('button').click();page.locator('[data-choice="1"]').click()
  expect(page.locator('.feedback')).to_contain_text('一加一等于二')
  page.locator('#next').click();page.reload();expect(page.locator('.q-stem')).to_have_text('真的吗？')
  page.goto(url+'#papers')
  page.locator('.paper-card').filter(has_text='数据结构入门').get_by_role('button').click()
  page.locator('[data-dot="5"]').click()
  page.locator('#blank-0').fill('FIFO')
  page.locator('#blank-1').fill('后入先出')
  page.locator('#submit-answer').click()
  expect(page.locator('.feedback-status')).to_have_text('✓ 回答正确')
  page.locator('#next').click()
  page.locator('#answer-input').fill('任务排到末尾，然后取出队头，按提交顺序打印。')
  page.locator('#submit-answer').click()
  expect(page.locator('.feedback-status')).to_have_text('✓ 回答正确')
  page.locator('#retry').click()
  page.locator('#answer-input').fill('不应该加入队尾。先处理队首，按提交顺序打印。')
  page.locator('#submit-answer').click()
  expect(page.locator('.feedback-status')).to_contain_text('待核对')
  page.reload()
  expect(page.locator('.feedback-status')).to_contain_text('待核对')
  page.locator('[data-self="incorrect"]').click()
  expect(page.locator('.feedback-status')).to_contain_text('再想一想')
  upload('verbs.csv','\ufeff单词,释义,例句\r\nrecall,回忆,"I recall, clearly."\r\ntake notes,记笔记,I take notes.','2 个词')
  page.get_by_role('button',name='查看释义').click(); expect(page.locator('#definition')).to_contain_text('I recall, clearly.')
  page.get_by_role('button',name='已掌握',exact=True).click();expect(page.locator('#term')).to_have_text('take notes')
  page.reload();expect(page.locator('#term')).to_have_text('take notes')
  page.locator('#test').click();page.locator('#typed').fill('wrong');page.locator('#spelling button').click()
  expect(page.locator('#result')).to_contain_text('参考拼写');page.reload();page.locator('#test').click();expect(page.locator('#result')).to_contain_text('wrong')
  page.get_by_role('button',name='下一词').click(); answer={'回忆':'recall','记笔记':'take notes'}[page.locator('#meaning').inner_text()]
  page.locator('#typed').fill(answer.upper());page.locator('#spelling button').click();page.get_by_role('button',name='查看成绩').click();expect(page.locator('#score')).to_have_text('答对 1 / 2');page.locator('#missed').click();expect(page.locator('#position')).to_contain_text('1 / 1')
  upload('vocab.tsv','meaning\tword\n测试\ttest','1 个词')
  upload('新词.txt','take notes - 记笔记\napple 苹果','2 个词')
  upload('words.json','{"title":"我的词","words":[{"word":"word","meaning":"单词"}]}','1 个词')
  page.locator('#open-import').click()
  page.locator('#paste-panel summary').click()
  page.locator('#question-text').fill('1. 先入先出的结构？\nA. 队列\nB. 栈\n答案：A\n2. 请解释。')
  page.locator('#recognize-text').click()
  expect(page.locator('#import-status')).to_contain_text('2 道题')
  expect(page.locator('#recognized-list')).to_contain_text('待核对')
  page.locator('#import-title-input').fill('粘贴题目')
  page.locator('#save-recognized').click()
  expect(page.locator('#import-status')).to_contain_text('已导入：粘贴题目')
  page.locator('[data-close]').click()
  page.locator('.paper-card').filter(has_text='粘贴题目').get_by_role('button').click()
  page.locator('[data-choice="0"]').click()
  expect(page.locator('.feedback-status')).to_contain_text('回答正确')
  page.locator('#next').click()
  page.locator('#answer-input').fill('我的答案')
  page.locator('#submit-answer').click()
  expect(page.locator('.feedback-status')).to_contain_text('待核对')

  word=io.BytesIO()
  with zipfile.ZipFile(word,'w',zipfile.ZIP_DEFLATED) as z:
   paragraphs=''.join('<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>' for line in
     ['1. 地球是平的。','答案：错误','解析：从太空看地球大致为球体。'])
   z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paragraphs+'</w:body></w:document>')
  page.locator('#open-import').click()
  page.locator('#material-file').set_input_files({'name':'试卷.docx','mimeType':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','buffer':word.getvalue()})
  expect(page.locator('#recognized-list')).to_contain_text('判断')
  expect(page.locator('#recognized-list')).to_contain_text('错误')
  page.locator('#save-recognized').click()
  expect(page.locator('#import-status')).to_contain_text('已导入：试卷')
  page.locator('[data-close]').click()
  page.reload()
  expect(page.locator('.paper-card').filter(has_text='试卷')).to_be_visible()
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  assert not errors,errors
  print(url, 'passed')
  ctx.close()
