const XML_LIMIT=16*1024*1024;
const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function wordDirectory(bytes) {
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=bytes.length-22;
  const limit=Math.max(0,end-65535);
  while (end>=limit && (data.getUint32(end,true)!==0x06054b50 ||
      end+22+data.getUint16(end+20,true)!==bytes.length)) end--;
  if (end<limit) throw Error('无法打开 Word 文档，请确认文件为 .docx');
  const count=data.getUint16(end+10,true);
  const entries=new Map();
  let at=data.getUint32(end+16,true);
  for (let i=0;i<count;i++) {
    if (at+46>end || data.getUint32(at,true)!==0x02014b50) throw Error('Word 文件目录损坏');
    const length=data.getUint16(at+28,true);
    const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+length));
    entries.set(name,{method:data.getUint16(at+10,true),length:data.getUint32(at+20,true),
      size:data.getUint32(at+24,true),at:data.getUint32(at+42,true)});
    at+=46+length+data.getUint16(at+30,true)+data.getUint16(at+32,true);
  }
  return {data,entries};
}

async function wordXML(bytes, directory, name) {
  const {data,entries}=directory, entry=entries.get(name);
  if (!entry) return null;
  const {method,length,size,at}=entry;
  if (size>XML_LIMIT || at+30>bytes.length || data.getUint32(at,true)!==0x04034b50) {
    throw Error('Word 文档内容过大或已损坏');
  }
  const offset=at+30+data.getUint16(at+26,true)+data.getUint16(at+28,true);
  if (offset+length>bytes.length) throw Error('Word 文档数据不完整');
  let content=bytes.subarray(offset,offset+length);
  if (method===8) {
    let decoder;
    try { decoder=new DecompressionStream('deflate-raw'); }
    catch { throw Error('此设备的浏览器内核暂不支持直接读取 Word，可更新浏览器或粘贴文档文字'); }
    const reader=new Blob([content]).stream().pipeThrough(decoder).getReader();
    const inflated=new Uint8Array(size);
    let pos=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      if (pos+value.length>size) { await reader.cancel(); throw Error('Word 文档解压大小异常'); }
      inflated.set(value,pos); pos+=value.length;
    }
    if (pos!==size) throw Error('Word 文档数据不完整');
    content=inflated;
  } else if (method!==0 || content.length!==size) throw Error('Word 文档的压缩格式无法读取');
  const xml=new DOMParser().parseFromString(new TextDecoder().decode(content),'application/xml');
  if (xml.querySelector('parsererror')) throw Error('Word 文档内容无法读取');
  return xml;
}

const wordElements=(root,name)=>Array.from(root.getElementsByTagNameNS(wordNS,name));
const wordValue=(root,name)=>wordElements(root,name)[0]?.getAttributeNS(wordNS,'val');

export async function readDocx(file) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  const directory=wordDirectory(bytes);
  const document=await wordXML(bytes,directory,'word/document.xml');
  if (!document) throw Error('未找到 Word 文档正文');
  const numbering=await wordXML(bytes,directory,'word/numbering.xml');
  const abstracts=new Map(), lists=new Map(), counters=new Map();
  if (numbering) {
    for (const node of wordElements(numbering,'abstractNum')) {
      const levels=new Map(wordElements(node,'lvl').map(level=>[level.getAttributeNS(wordNS,'ilvl'),level]));
      abstracts.set(node.getAttributeNS(wordNS,'abstractNumId'),levels);
    }
    for (const list of wordElements(numbering,'num')) {
      lists.set(list.getAttributeNS(wordNS,'numId'),{
        levels:abstracts.get(wordValue(list,'abstractNumId')),
        overrides:wordElements(list,'lvlOverride')
      });
    }
  }
  return wordElements(document,'p').map(paragraph=>{
    let text='';
    for (const child of paragraph.getElementsByTagNameNS(wordNS,'*')) {
      if (child.localName==='t') text+=child.textContent;
      else if (child.localName==='tab') text+='\t';
      else if (child.localName==='br' || child.localName==='cr') text+='\n';
    }
    const num=wordElements(paragraph,'numPr')[0];
    if (!num || !text.trim()) return text;
    const id=wordValue(num,'numId'), depth=wordValue(num,'ilvl') || '0', list=lists.get(id);
    const level=list?.levels?.get(depth);
    if (!level) return text;
    const style=wordValue(level,'numFmt');
    if (!['decimal','upperLetter'].includes(style)) return text;
    const override=list.overrides.find(node=>node.getAttributeNS(wordNS,'ilvl')===depth);
    const first=Number((override && wordValue(override,'startOverride')) || wordValue(level,'start') || 1);
    const counter=id+':'+depth, next=(counters.get(counter) ?? first-1)+1;
    counters.set(counter,next);
    for (const key of counters.keys()) {
      if (key.startsWith(id+':') && Number(key.split(':')[1])>Number(depth)) counters.delete(key);
    }
    if (style==='upperLetter' && (next<1 || next>26)) return text;
    return (style==='decimal'?next:String.fromCharCode(64+next))+'. '+text;
  }).join('\n');
}
