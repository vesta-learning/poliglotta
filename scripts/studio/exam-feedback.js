import {itemFeedback} from './item-feedback.js'
// The exercise's own lesson is authoritative. A nearby word such as "in"
// does not imply the question tests prepositions.
const hints = {
  'subject-pronouns-0':['Il fratello è il soggetto di is. Puoi sostituire He con il suo nome. Him è un complemento, come in I know him.','Use the subject form He before is. Him is the object form, as in I know him.'],
  'subject-pronouns-1':['My sister and I comprende chi parla. Usa we per includerti nel gruppo. They escluderebbe chi parla.','My sister and I includes the speaker. We includes you in the group. They would leave you out.'],
  'subject-pronouns-3':['My friends è plurale. Il pronome è il soggetto di live, quindi usa they. Dopo un verbo potresti dire I know them.','My friends is plural. Use they as the subject of live. Compare I know them, where them is the object.'],
  'be-positive-1':['My aunt and I equivale a we. Il verbo concorda con entrambe le persone, anche se la parola più vicina è I.','My aunt and I means we. The whole subject takes are even though the last word is I.'],
  'be-negative-3':['Con I la forma è am. Aggiungi not per negare. La forma breve è I’m not.','I takes am. Put not after am. The short form is I’m not.'],
  'be-questions-1':['Il soggetto è your name, al singolare. Parti da Your name is Sara e porta is davanti al soggetto.','Your name is singular. Start with Your name is Sara and move is before the subject.'],
  'articles-basic-0':['In hour la h è muta. La prima cosa che senti è una vocale, proprio come in our.','Hour sounds like our. The h is silent, so the first sound is a vowel.'],
  'articles-basic-1':['Young inizia con lo stesso suono di yes. È un suono consonantico, quindi serve a.','Young begins with the consonant sound at the start of yes, so use a.'],
  'articles-basic-2':['European inizia con lo stesso suono di you. La lettera E non basta per scegliere l’articolo.','European starts with the consonant sound in you. Listen to the sound even though the first letter is E.'],
  'articles-basic-3':['Ascolta extra, la parola che segue subito l’articolo. Si dice a chair ma an extra chair.','The article comes directly before extra, which starts with a vowel sound. Compare a chair and an extra chair.'],
  'regular-plurals-1':['Watch termina con il suono di ch in church. Aggiungi una sillaba, scritta -es.','Watch ends in the ch sound in church. Add a syllable, written -es.'],
  'regular-plurals-2':['Prima della y di baby c’è una consonante. Sostituisci y con ies.','The b before the final y is a consonant. Replace y with ies.'],
  'regular-plurals-3':['Prima della y di key c’è una vocale. Conserva la y e aggiungi s.','The e before y in key is a vowel. Keep the y and add s.'],
  'third-person-2':['Leo and Ava equivale a they. Con due persone usa wash. Con la sola Ava diresti Ava washes.','Leo and Ava means they. Use wash for the pair. For Ava alone, say Ava washes.'],
  'present-questions-1':['Children è già il plurale di child. Confronta Does the child eat? e Do the children eat?','Children is the plural of child. Compare Does the child eat? and Do the children eat?'],
  'possessive-s-1':['Both boys indica due proprietari. Parti da boys e aggiungi solo l’apostrofo dopo la s.','Both boys means there are two owners. Start with the plural boys and add the apostrophe after s.'],
  'countability-1':['Conta le ciotole. Three bowls è plurale, anche se soup è un nome non numerabile.','Count the bowls. Three bowls is plural even though soup is uncountable.'],
  'countability-2':['Il soggetto ha come nucleo one bag. Cambiando la quantità ottieni Two bags of rice are on the floor.','The head of the subject is bag. Change the quantity and you get Two bags of rice are on the floor.'],
  'some-any-0':['È un’offerta. Some indica una quantità indefinita di acini. A richiederebbe un nome singolare, come a grape.','This is an offer. Some suggests an unspecified number of grapes. A needs a singular noun, as in a grape.'],
  'much-many-3':['Qui conti le fette. Confronta How much bread? con How many slices of bread?','You are counting slices. Compare How much bread? with How many slices of bread?'],
  'continuous-1':['Per sit, una sola vocale breve precede la consonante finale. Raddoppia la t prima di -ing. Siting deriva da site, collocare.','Sit has one short vowel followed by a single final consonant. Double the t before -ing. Siting comes from site, meaning to position something.'],
  'likes-2':['Puoi dire I love swimming o I love to swim. Per usare swim senza -ing serve to.','Both I love swimming and I love to swim work. The infinitive after love needs to.'],
  'basic-linkers-1':['I missed lunch contiene un soggetto e un verbo. Usa because. Con because of servirebbe un nome, per esempio because of the delay.','I missed lunch has a subject and a verb. Use because before this clause. Because of takes a noun phrase such as the delay.'],
}
export function examFeedback(slug,index,answer,existing,lesson){
  const pair=hints[slug+'-'+index]
  return Object.fromEntries(['it','en'].map((lang,i)=>{
    const original=existing?.[lang]?.trim()
    const rule=lesson[lang][slug].corpo.split('\n')[0]
    const entry=lesson.exam?.[slug]?.[index]
    return [lang,original||pair?.[i]||(entry?itemFeedback(slug,entry[0],answer,entry[2],rule,lang):rule)]
  }))
}
