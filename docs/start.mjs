import { validateBank, validateCatalog } from './banks.mjs';
import { startPractice } from './app.js';
async function readJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('无法读取 ' + path);
  return response.json();
}
try {
  const catalog = await readJSON('./banks/catalog.json');
  validateCatalog(catalog);
  const url = new URL(location.href);
  const id = url.searchParams.get('bank') || catalog[0].id;
  const picker = document.getElementById('bank-picker');
  for (const entry of catalog) picker.add(new Option(entry.title, entry.id));
  picker.onchange = () => {
    url.searchParams.set('bank', picker.value);
    url.hash = 'papers';
    location.assign(url);
  };
  if (!catalog.some(entry => entry.id === id)) throw new Error('未找到此题库');
  picker.value = id;
  const bank = await readJSON('./banks/' + id + '.json');
  validateBank(bank);
  startPractice(bank, id);
} catch (error) {
  const main = document.getElementById('main');
  const home = document.createElement('a');
  home.href = './';
  home.textContent = '返回默认题库';
  main.replaceChildren(error.message + '。',home);
}
