export const spanish={
  'subject-pronouns':['Pronombres de sujeto','En español puedes decir «Somos amigos». En inglés necesitas el sujeto. Si formas parte del grupo, usa we. Si hablas de otras personas, usa they.\n> Sara and I are friends. We share a desk.\nSara y yo compartimos pupitre.\n> My cousins live in Canada. They speak French.\nMis primos hablan francés. Para una cosa usa it. Escribe I siempre en mayúscula.'],
  'de-pronouns':['Pronombres personales','El alemán distingue el singular informal (du), el plural informal (ihr) y el trato formal (Sie, siempre con mayúscula). Er/sie/es siguen el género gramatical del sustantivo.'],
  'de-sein':['Presente de sein','Maria equivale a sie en singular. Por eso se dice Maria ist Ärztin. Compara ich bin, du bist, wir sind e ihr seid.'],
  'de-articles':['Artículos definidos','Aprende cada nombre con su artículo. En nominativo, Tisch es masculino (der), Lampe femenino (die) y Buch neutro (das). El plural lleva die.'],
  'de-v2':['El verbo en segunda posición','En una oración declarativa principal, Morgen ocupa la primera posición. A continuación van el verbo conjugado y el sujeto, en ese orden.'],
  'de-negation':['Negación','Usa kein con sustantivos sin artículo o con artículo indefinido. Para negar un adjetivo o la acción del verbo suele usarse nicht.'],
  'de-haben':['Presente de haben','haben es esencial para expresar posesión y formar el pasado: ich habe, du hast, er/sie/es hat, wir haben, ihr habt, sie/Sie haben.'],
  'de-regular-verbs':['Verbos regulares en presente','Quita -en al infinitivo para obtener la raíz y añade -e, -st, -t, -en, -t, -en según el sujeto.'],
  'de-accusative':['Introducción al acusativo','El acusativo marca el objeto directo. En singular solo cambia el masculino: der → den, ein → einen y kein → keinen.'],
  'de-numbers':['Números del 0 al 100','Aprende 0–12 y las decenas. Entre 21 y 99 se lee primero la unidad unida por und: einundzwanzig (21).'],
  'de-time':['Decir la hora','En alemán cotidiano halb significa media hora antes de la hora siguiente: halb drei son las 2:30.']
}
export function imageUrl(value){
  try{
    const url=new URL(value)
    if(url.protocol==='https:'&&!url.username&&!url.password&&!/[\s()]/.test(value))return url.href
  }catch{}
}
export function format(node,text){
  node.replaceChildren()
  for(const chunk of text.split(/(!\[[^\]\n]+\]\(https:\/\/[^\s()]+\))/g)){
    const match=/^!\[([^\]]+)\]\((.+)\)$/.exec(chunk)
    const src=match&&imageUrl(match[2])
    if(src){
      const img=document.createElement('img')
      img.referrerPolicy='no-referrer'
      img.loading='lazy'
      img.alt=match[1]
      img.src=src
      node.append(img)
    }else if(chunk)inline(node,chunk)
  }
}
function inline(node,text){
  for(const part of text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|\x60[^\x60\n]+\x60)/g).entries()){
    const [i,s]=part
    if(i%2===0){node.append(s);continue}
    const el=document.createElement(s[0]==='*'?'strong':s[0]==='_'?'em':'code')
    const n=s.startsWith('**')?2:1
    el.textContent=s.slice(n,-n)
    node.append(el)
  }
}
export function priority(record,notes,counts){
  const state=notes[record.id+'@'+record.revision]?.status
  return (counts.get(record.id)||0)*3+({'Sospendere':12,'Da correggere':9,'Ambiguo':6,'Livello da verificare':3,'Sembra corretto':-1}[state]||0)
}
