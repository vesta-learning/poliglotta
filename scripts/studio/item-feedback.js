// Explanations shared by a minimal pair, anchored to the words in this item.
// Only use a cue when it is present in the prompt.
export function itemFeedback(slug, stem, a, b, rule, lang) {
  const [before, after] = stem.split('___')
  const left = before.trim().split(/\s+/).slice(-3).join(' ')
  const right = after
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .join(' ')
    .replace(/[.?!,]$/, '')
  const it = lang === 'it'
  const note = (italian, english) => (it ? italian : english)
  const phrase = [left, a, right].filter(Boolean).join(' ')
  const pick = (pattern) => stem.match(pattern)?.[0]
  const time = pick(
    /\b(?:yesterday|last \w+|an hour ago|in \d{4}|\w+ (?:days|weeks|years) ago|now|every \w+|on Sundays|usually|ever|never|yet|already|just)\b/i,
  )
  const lower = a.toLowerCase()
  switch (slug) {
    case 'be-positive':
    case 'be-negative':
    case 'be-questions':
    case 'past-be':
    case 'have-got':
    case 'continuous': {
      if (!/^(am|is|are|was|were|has|have)(n't)?$/i.test(a)) break
      const subject =
        before.trim() && !/^(why|where|when|how)$/i.test(before.trim())
          ? before.trim()
          : right.replace(/\s+(?:got|your|too|open|in|here|at|cold|late|asleep|with)\b.*/i, '')
      const s = subject.match(/^(?:I|you|we|they|he|she|it|these|those)\b/i)?.[0] || subject
      const group = /^(am|was|is|has)/i.test(a)
        ? /^I$/i.test(s)
          ? 'I'
          : 'he / she / it'
        : /^you$/i.test(s)
          ? 'you'
          : 'we / they'
      return note(
        `Il soggetto «${s}» segue il modello ${group} → ${a}. ${
          /n’t|n't/.test(a)
            ? 'La negazione non cambia l’accordo.'
            : !before.trim()
              ? 'Nella domanda l’ausiliare precede il soggetto.'
              : `La forma «${b}» richiederebbe un soggetto diverso.`
        }`,
        `Match “${s}” to the pattern ${group} → ${a}. ${
          /n’t|n't/.test(a)
            ? 'The negative keeps the same agreement.'
            : !before.trim()
              ? 'The auxiliary comes before the subject in this question.'
              : `“${b}” would need a different subject.`
        }`,
      )
    }
    case 'regular-plurals':
      return note(
        `«${left}» indica più di un uccello. A bird aggiungi -s.`,
        `“${left}” means more than one bird. Add -s to bird.`,
      )
    case 'present-simple':
    case 'third-person':
    case 'frequency':
    case 'now-vs-usually':
      if (a === 'always')
        return note(
          'Am è già presente. Inserisci always subito dopo am.',
          'Am is already there. Place always directly after it.',
        )
      if (a === 'never')
        return note(
          'Never significa già “mai”. Non aggiungere una seconda negazione con doesn’t.',
          'Never already makes the statement negative. Do not add a second negative with doesn’t.',
        )
      if (time === 'now')
        return note(
          `“Now” indica l’azione in corso. In «${phrase}» serve be concordato con il soggetto prima del verbo in -ing.`,
          `“Now” signals an action in progress. In “${phrase}”, the -ing form needs a form of be that agrees with the subject.`,
        )
      return note(
        `Con «${left}» usa «${a}» al presente semplice. ${
          a === 'teaches'
            ? 'Teach termina in -ch e prende -es.'
            : a.endsWith('s')
              ? 'La terza persona singolare richiede -s.'
              : 'La desinenza -s si usa solo con la terza persona singolare.'
        }`,
        `Use “${a}” with “${left}” in the simple present. ${
          a === 'teaches'
            ? 'Teach ends in -ch and takes -es.'
            : a.endsWith('s')
              ? 'The third-person singular needs -s.'
              : 'Only the third-person singular takes -s.'
        }`,
      )
    case 'third-person-y': {
      const base = a.endsWith('ies') ? `${a.slice(0, -3)}y` : a.slice(0, -1)
      return `${base} → ${a}. ${
        a.endsWith('ies')
          ? note(
              `Prima di y c’è la consonante ${base.at(-2)}. Sostituisci y con -ies.`,
              `The consonant ${base.at(-2)} precedes y. Change y to -ies.`,
            )
          : note(
              `Prima di y c’è la vocale ${base.at(-2)}. Conserva la y e aggiungi -s.`,
              `The vowel ${base.at(-2)} precedes y. Keep y and add -s.`,
            )
      }`
    }
    case 'present-negative':
    case 'present-questions':
    case 'past-questions':
    case 'emphatic-do':
      if (/^(do|does|did)(n't)?$/i.test(a))
        return note(
          `«${phrase}» richiede ${a} per concordare con il soggetto. Il verbo principale resta alla forma base.`,
          `In “${phrase}”, ${a} agrees with the subject. Keep the main verb in the base form.`,
        )
      return note(
        `In «${left}» l’ausiliare esprime già il tempo. Usa la forma base «${a}» invece di «${b}».`,
        `The auxiliary in “${left}” already carries the tense. Use the base form “${a}” rather than “${b}”.`,
      )
    case 'short-answers':
      return note(
        `Riprendi l’ausiliare della domanda. Con «${before.split('?').at(-1).trim()}» la risposta breve termina con ${a}.`,
        `Echo the auxiliary from the question. With “${before.split('?').at(-1).trim()}”, the short answer ends in ${a}.`,
      )
    case 'possessive-adjectives':
      return note(
        `Prima di «${right}» indica il possessore con ${a}. ${b} è invece un pronome soggetto.`,
        `Before “${right}”, show ownership with ${a}. ${b} is a subject pronoun.`,
      )
    case 'possessive-s':
      return a.endsWith("'")
        ? note(
            'Two brothers indica due proprietari. Aggiungi solo l’apostrofo dopo la s di brothers.',
            'Two brothers share the car. Add just an apostrophe to the plural brothers.',
          )
        : note(
            `Un solo proprietario. Aggiungi ’s a ${a.split("'")[0]} per indicare a chi appartiene «${right}».`,
            `There is one owner. Add ’s to ${a.split("'")[0]} to show who owns the ${right}.`,
          )
    case 'demonstratives':
      return note(
        `«${right}» indica ${/these|those/i.test(a) ? 'più elementi' : 'un solo elemento'}${/over there/.test(stem) ? ' lontano da chi parla' : ' vicino a chi parla'}. Perciò scegli ${a}.`,
        `“${right}” refers to ${/these|those/i.test(a) ? 'several things' : 'one thing'}${/over there/.test(stem) ? ' away from' : ' near'} the speaker. Choose ${a}.`,
      )
    case 'irregular-plurals':
      return `${{ men: 'man', women: 'woman', teeth: 'tooth', people: 'person' }[a]} → ${a}. ${note(
        'È un plurale irregolare. Non basta aggiungere -s.',
        'This is an irregular plural. Adding -s will not work.',
      )}`
    case 'adjectives':
      return a.includes(' ')
        ? note(
            `In «${a}» l’aggettivo precede il nome che descrive.`,
            `In “${a}”, the adjective comes before the noun it describes.`,
          )
        : note(
            `Il colore «${a}» resta invariato anche al plurale. La -s di «${b}» non serve.`,
            `The colour adjective “${a}” stays unchanged even with a plural noun. Drop the -s in “${b}”.`,
          )
    case 'definite-article':
      return a === 'The'
        ? note(
            `«${right}» riprende un oggetto già introdotto nella prima frase. The segnala che sappiamo quale.`,
            `“${right}” refers back to the object introduced in the first sentence. The tells us which one.`,
          )
        : note(
            `«${right.split(' ')[0]}» comincia con un suono ${a === 'an' ? 'vocalico' : 'consonantico'}. Per la prima menzione scegli ${a}.`,
            `“${right.split(' ')[0]}” starts with a ${a === 'an' ? 'vowel' : 'consonant'} sound. Use ${a} on first mention.`,
          )
    case 'existence':
      return note(
        `Guarda il nome che segue. «${right}» richiede ${a} nella costruzione con there.`,
        `Look at the noun after the gap. “${right}” takes ${a} in the there construction.`,
      )
    case 'place':
      return note(
        `Il dettaglio decisivo è «${pick(/flat surface|inside|below|surface/)}». Scegli ${a} per esprimere ${{ in: 'posizione interna', on: 'contatto con una superficie', under: 'posizione inferiore' }[a]}.`,
        `The clue is “${pick(/flat surface|inside|below|surface/)}”. Use ${a} for ${{ in: 'an enclosed space', on: 'contact with a surface', under: 'a lower position' }[a]}.`,
      )
    case 'countability':
      return a === 'is'
        ? note(
            'Il soggetto è milk, nome non numerabile. In my cup specifica dove si trova il latte.',
            'Milk is uncountable. In my cup tells us where the milk is.',
          )
        : note(
            'Il verbo concorda con two bags, al plurale. Of flour indica il contenuto.',
            'The verb agrees with two bags, a plural subject. Of flour identifies the contents.',
          )
    case 'some-any':
      return note(
        `«${right}» non può prendere l’articolo singolare ${b}. Usa ${a}${a === 'any' ? ' nella frase negativa.' : ' per una quantità imprecisata.'}`,
        `“${right}” cannot take the singular article ${b}. Use ${a}${a === 'any' ? ' in this negative statement.' : ' for an unspecified quantity.'}`,
      )
    case 'much-many':
      return note(
        `Qui ${a === 'many' ? 'conti singole unità' : 'chiedi una quantità senza specificare unità'}. La domanda comincia con How ${a} ${right.split(' ')[0]}?`,
        `You are asking about ${a === 'many' ? 'individual items' : 'an amount without a unit'}. Start with “How ${a} ${right.split(' ')[0]}”.`,
      )
    case 'time-prepositions':
      return note(
        `«${right}» indica ${a === 'at' ? 'un istante preciso' : 'un mese'}. Usa ${a}.`,
        `“${right}” is ${a === 'at' ? 'a precise point in time' : 'a month'}. Use ${a}.`,
      )
    case 'wh-questions':
      return note(
        `La risposta «${stem.split('? ')[1]}» esprime ${{ Why: 'il motivo', When: 'l’ora', Where: 'il luogo' }[a]}. Chiedilo con ${a}.`,
        `“${stem.split('? ')[1]}” gives ${{ Why: 'a reason', When: 'a time', Where: 'a location' }[a]}. Ask for it with ${a}.`,
      )
    case 'object-pronouns':
      return note(
        `Dopo «${left}» serve la forma complemento ${a}. La corrispondente forma soggetto è ${b}.`,
        `After “${left}”, use the object form ${a}. The corresponding subject form is ${b}.`,
      )
    case 'can':
    case 'imperative':
      return note(
        `«${phrase}» usa la forma base. ${
          slug === 'can'
            ? 'Can non prende -s e regge un infinito senza to.'
            : 'L’ordine è rivolto a you. Per negarlo si usa don’t.'
        }`,
        `“${phrase}” uses the base form. ${
          slug === 'can'
            ? 'Can never takes -s and is followed by an infinitive without to.'
            : 'The command is addressed to you. Negate it with don’t.'
        }`,
      )
    case 'likes':
      return note(
        `In «${phrase}» usa la forma in -ing. ${
          stem.includes('like')
            ? 'Anche to play è possibile, ma non play da solo.'
            : 'Enjoy richiede un nome o un verbo in -ing.'
        }`,
        `Use the -ing form in “${phrase}”. ${
          stem.includes('like')
            ? 'To play would also work, but play alone cannot follow like.'
            : 'Enjoy takes a noun or an -ing form.'
        }`,
      )
    case 'basic-linkers':
      return note(
        `«${right}» ${
          {
            and: 'aggiunge un secondo oggetto',
            but: 'contrasta con la descrizione precedente',
            because: 'introduce la causa con soggetto e verbo',
          }[a]
        }. Usa ${a}.`,
        `“${right}” ${
          {
            and: 'adds a second object',
            but: 'contrasts with the earlier description',
            because: 'gives a reason with its own subject and verb',
          }[a]
        }. Use ${a}.`,
      )
  }
  const word = left.split(' ').at(-1)
  const head = right.split(' ')[0]
  switch (slug) {
    case 'continuous':
      return note(
        'Dance perde la e finale prima di -ing. Con we are ottieni we are dancing.',
        'Drop the final e of dance before -ing. With we are, this gives we are dancing.',
      )
    case 'past-simple':
    case 'time-order':
    case 'present-perfect-vs-past-simple':
      if (time && !/ever|never/i.test(time))
        return note(
          `«${time}» colloca l’evento in un periodo concluso. Anche qui il passato semplice è «${a}». «${b}» cambierebbe il tempo.`,
          `“${time}” places the event in a finished period. Keep “${a}” in the simple past. “${b}” changes the tense.`,
        )
      if (time)
        return note(
          `Con «${time}» dopo have, il participio ${a} descrive l’esperienza fino a oggi. ${b} è il passato semplice.`,
          `With “${time}” after have, use the participle ${a} for experience up to now. ${b} is simple past.`,
        )
      break
    case 'past-continuous':
    case 'arrangements':
    case 'future-continuous':
    case 'perfect-continuous':
    case 'past-perfect-continuous':
    case 'future-perfect-continuous':
    case 'perfect-aspect': {
      const why = a.endsWith('ing')
        ? note('Il verbo che segue be prende -ing.', 'The verb following be takes -ing.')
        : a.includes('been')
          ? note(
              'Been è il participio di be e collega have al verbo in -ing.',
              'Been is the past participle of be. It connects have to the -ing form.',
            )
          : slug === 'perfect-aspect'
            ? note(
                'Qui contano i risultati raggiunti, quindi usa il participio passato.',
                'The number of completed results matters here, so use the past participle.',
              )
            : note(
                'La forma dell’ausiliare deve rispettare il soggetto e il momento dell’azione.',
                'The auxiliary must match both the subject and the time of the action.',
              )
      return note(`Osserva «${phrase}». `, `Look at “${phrase}”. `) + why
    }
    case 'going-to':
    case 'future-choice':
      return (
        note(`In «${phrase}» `, `In “${phrase}”, `) +
        (/going to/.test(phrase)
          ? note(
              'going to richiede be prima di going e la forma base dopo to.',
              'going to needs be before going and the base form after to.',
            )
          : /will|'ll/.test(phrase)
            ? note(
                'dopo will serve la forma base per esprimere la decisione.',
                'will takes a base verb to express the decision.',
              )
            : note(
                'l’accordo già preso si esprime con be + verbo in -ing.',
                'the prior arrangement is expressed with be and an -ing form.',
              ))
      )
    case 'first-conditional':
    case 'zero-conditional':
    case 'time-clauses':
    case 'unless':
    case 'second-conditional':
      if (a === 'unless')
        return note(
          `Unless introduce l’eccezione «${right}». Prova a sostituirlo con if … not.`,
          `Unless introduces the exception “${right}”. Try replacing it with if … not.`,
        )
      return (
        note(`Nella parte «${phrase}» `, `In “${phrase}”, `) +
        (/\b(will|would|could|might|should)\b|'ll|’ll|'d|’d/i.test(left)
          ? note(`il modale regge la forma base ${a}.`, `the modal takes the base form ${a}.`)
          : slug === 'second-conditional'
            ? note(
                `il passato ${a} esprime una situazione ipotetica, non un fatto passato.`,
                `the past form ${a} marks a hypothetical situation rather than past time.`,
              )
            : note(
                `usa il presente ${a} con questo soggetto. ${rule}`,
                `use present tense ${a} with this subject. ${rule}`,
              ))
      )
    case 'comparatives':
    case 'superlatives':
    case 'degree':
    case 'paired-comparison':
      return (
        note(`La forma da ricostruire è «${phrase}». `, `Build the phrase “${phrase}”. `) +
        (/\b(?:very|more \w+er)\b/.test(b)
          ? note(
              'Un comparativo già formato non si rafforza con very o con un secondo more.',
              'An existing comparative cannot be intensified with very or a second comparative marker.',
            )
          : rule)
      )
    case 'equality':
    case 'advanced-comparison':
      if (slug === 'advanced-comparison' && !['many', 'much'].includes(a))
        return note(
          `In «${phrase}» il rapporto numerico richiede as … as. Than seguirebbe un comparativo.`,
          `In “${phrase}”, the ratio requires as … as. Than would follow a comparative.`,
        )
      if (a === 'many' || a === 'much')
        return note(
          `«${head}» ${a === 'many' ? 'è plurale e numerabile' : 'indica una quantità non numerabile'}. Completa la misura con as ${a} ${head} as.`,
          `“${head}” is ${a === 'many' ? 'a countable plural' : 'uncountable here'}. Build the comparison with as ${a} ${head} as.`,
        )
      return note(
        `«${phrase}» esprime uguaglianza. Ripeti as sui due lati senza aggiungere -er o than.`,
        `“${phrase}” compares equal degrees. Use as on both sides without -er or than.`,
      )
    case 'too-enough':
      return a.startsWith('too')
        ? note(
            `«${a}» segnala che si supera un limite. Too precede l’aggettivo ${a.split(' ')[1]}.`,
            `“${a}” exceeds a limit. Too comes before the adjective ${a.split(' ')[1]}.`,
          )
        : note(
            `«${a}» indica una quantità sufficiente. Enough ${a.startsWith('enough') ? 'precede il nome.' : 'segue l’aggettivo.'}`,
            `“${a}” expresses sufficiency. Enough comes ${a.startsWith('enough') ? 'before the noun.' : 'after the adjective.'}`,
          )
    case 'manner':
      return (
        note(
          `Come si svolge l’azione «${word}»? L’avverbio è ${a}. `,
          `How is the action “${word}” performed? The adverb is ${a}. `,
        ) +
        (a === 'fast'
          ? note('Fast è già un avverbio.', 'Fast is already an adverb.')
          : a === 'well'
            ? note('Good descrive un nome.', 'Good describes a noun.')
            : note(
                'La terminazione -ly trasforma l’aggettivo in avverbio.',
                'The ending -ly turns the adjective into an adverb.',
              ))
      )
    case 'obligation':
      return (
        note(`In «${phrase}» `, `In “${phrase}”, `) +
        (a === 'leave'
          ? note('dopo had to occorre la forma base.', 'had to takes a base verb.')
          : pick(/\bdoes?\b/i)
            ? note('l’ausiliare porta l’accordo. Mantieni have.', 'the auxiliary carries agreement. Keep have.')
            : note(`il soggetto ${left} richiede ${a} davanti a to.`, `the subject ${left} takes ${a} before to.`))
      )
    case 'possessive-pronouns':
      return note(
        `«${a}» sostituisce possessivo e nome insieme. Non ripetere il nome dopo ${a}.`,
        `“${a}” replaces the possessive and noun together. Do not repeat the noun after ${a}.`,
      )
    case 'agreement-complex': {
      const subject = before.trim().split(' of ')[0]
      return note(
        `Il verbo ${a} concorda con «${subject}». Il gruppo che inizia con of non determina l’accordo.`,
        `The verb ${a} agrees with “${subject}”. The phrase starting with of does not control agreement.`,
      )
    }
    case 'indefinites':
      if (word === 'anyone')
        return note(
          'Does esprime già l’accordo con anyone. Il verbo resta know.',
          'Does already agrees with anyone. The main verb remains know.',
        )
      return note(
        `Il pronome ${before.split(' ')[0]} regge il singolare ${a} anche se descrive un gruppo.`,
        `The pronoun ${before.split(' ')[0]} takes singular ${a}, even when it refers to a group.`,
      )

    case 'gerund-subject':
    case 'determiners':
      return (
        note(
          `Controlla quale elemento di «${before.trim()}» determina il numero del verbo ${a}. `,
          `Check which part of “${before.trim()}” controls agreement with ${a}. `,
        ) + rule
      )
    case 'verb-patterns':
    case 'reporting-verbs':
    case 'past-ability':
    case 'causative-bare':
    case 'preference':
      return (
        note(`Impara la sequenza «${left} ${a}». `, `Learn the pattern “${left} ${a}”. `) +
        (/^((not )?to )/.test(a)
          ? note('Qui l’infinito mantiene to.', 'Here the infinitive keeps to.')
          : a.endsWith('ing')
            ? note('Qui il complemento è una forma in -ing.', 'The complement here takes the -ing form.')
            : slug === 'preference' && !/rather$/i.test(left)
              ? note(
                  'Con un nuovo soggetto usa il passato per esprimere una preferenza attuale.',
                  'With a change of subject, the past form expresses a present preference.',
                )
              : note('Qui serve la forma base senza to.', 'This construction takes a bare infinitive.'))
      )
    case 'verb-meaning':
      return (
        note(`«${left} ${a}» `, `“${left} ${a}” `) +
        (a.startsWith('to ')
          ? note(
              'guarda all’azione da compiere. La forma in -ing rimanderebbe invece a un’attività già iniziata.',
              'looks ahead to what someone is to do. The -ing form would refer to an activity already under way or in the past.',
            )
          : note(
              'rimanda all’attività già svolta o interrotta. To + infinito indicherebbe un’azione da compiere.',
              'refers to an activity already performed or interrupted. A to-infinitive would point ahead to an action.',
            ))
      )
    case 'indefinite-place':
      return a === 'nowhere'
        ? note(
            `Nowhere contiene già la negazione. Mantieni il verbo «${word}» in forma affermativa.`,
            `Nowhere already contains the negative. Keep “${word}” affirmative.`,
          )
        : note(
            `In «${phrase}» anywhere lascia aperta la scelta del luogo. Nowhere aggiungerebbe una negazione.`,
            `In “${phrase}”, anywhere leaves the location open. Nowhere would add a negative.`,
          )
    case 'stative':
      return a.endsWith('ing')
        ? note(
            `«${phrase}» descrive un’attività in corso. Qui il verbo ha un significato dinamico.`,
            `“${phrase}” is an activity in progress. The verb has a dynamic meaning here.`,
          )
        : note(
            `«${a}» descrive uno stato. La forma progressiva «${b}» non esprime naturalmente questo significato.`,
            `“${a}” describes a state. The progressive “${b}” is unnatural in this sense.`,
          )
    case 'defining-relative':
      return a === 'who called'
        ? note(
            'Who è il soggetto di called. Non puoi ometterlo.',
            'Who is the subject of called and cannot be dropped.',
          )
        : note(
            `«${left}» è già il complemento di «${a}». Il pronome finale di «${b}» lo ripeterebbe.`,
            `“${left}” already supplies the object of “${a}”. The final pronoun in “${b}” would repeat it.`,
          )
    case 'quantifiers':
      return note(
        `«${head}» è ${a.includes('few') ? 'un plurale numerabile' : 'non numerabile in questo contesto'}. Perciò usa ${a}.`,
        `“${head}” is ${a.includes('few') ? 'a countable plural' : 'uncountable here'}. Use ${a}.`,
      )
    case 'either-neither':
      return /^(either|neither)$/i.test(a)
        ? note(
            `«${a} ${head}» ${
              lower === 'neither'
                ? 'esclude entrambe le possibilità.'
                : 'ammette indifferentemente una delle due possibilità.'
            }`,
            `“${a} ${head}” ${
              lower === 'neither' ? 'rules out both possibilities.' : 'allows either of the two possibilities.'
            }`,
          )
        : note(`Dopo ${word} usa il singolare ${a}.`, `Use the singular ${a} after ${word}.`)
    case 'participial-adjectives':
      return a.endsWith('ing')
        ? note(
            `«${a}» descrive ciò che provoca la reazione. «${b}» descriverebbe chi la prova.`,
            `“${a}” describes the trigger. “${b}” would describe someone experiencing the feeling.`,
          )
        : note(
            `«${a}» descrive chi prova l’emozione. «${b}» ne descriverebbe la causa.`,
            `“${a}” describes the person experiencing the feeling. “${b}” would describe its cause.`,
          )
    case 'third-conditional':
    case 'modal-perfect':
    case 'past-criticism':
    case 'future-perfect':
    case 'passive-modal':
    case 'passive':
    case 'passive-two-objects':
    case 'reporting-passive':
    case 'mixed-conditionals':
      if (a === 'to')
        return note(`In «${phrase}» to introduce il destinatario.`, `In “${phrase}”, to marks the recipient.`)
      if (/^(?:have|had|been|was|were|be)$/i.test(word) && !a.includes(' ') && a !== 'have')
        return note(
          `Dopo ${word} usa il participio passato «${a}» invece di «${b}».`,
          `After ${word}, use the past participle “${a}” instead of “${b}”.`,
        )
      return note(`Ricostruisci il gruppo verbale «${phrase}». `, `Rebuild the verb phrase “${phrase}”. `) + rule
    case 'reduced-relative':
      return (
        note(`«${left} ${a}» abbrevia una relativa `, `“${left} ${a}” shortens a relative clause `) +
        (a.endsWith('ing')
          ? note(
              'attiva. Il nome precedente compie l’azione.',
              'with active meaning. The preceding noun performs the action.',
            )
          : note(
              'passiva. Il nome precedente subisce l’azione.',
              'with passive meaning. The preceding noun receives the action.',
            ))
      )
    case 'participle-clause':
      return note(
        `Chi compie l’azione «${before.trim()}»? Il soggetto di «${a}» deve essere anche il soggetto implicito del participio.`,
        `Who performs the action in “${before.trim()}”? The subject of “${a}” must also be the understood subject of the participle.`,
      )
    case 'hedging':
      return note(
        `«${a}» lascia spazio a un’interpretazione diversa. «${b}» presenterebbe come certo ciò che i dati non stabiliscono.`,
        `“${a}” leaves room for another interpretation. “${b}” would express more certainty than the evidence warrants.`,
      )
    case 'subject-questions':
      return /\bdid\b/i.test(before)
        ? note(
            `In «${phrase}» did porta già il passato. Who chiede il complemento e il verbo resta alla forma base.`,
            `In “${phrase}”, did already carries past tense. Who asks about the object and the main verb stays in the base form.`,
          )
        : note(
            `Who è il soggetto di ${a}. Il passato si esprime direttamente sul verbo.`,
            `Who is the subject of ${a}. Mark the past directly on the verb.`,
          )
    case 'double-object':
      return a === 'to'
        ? note(
            `La cosa trasferita precede il destinatario «${right}». Introduci il destinatario con to.`,
            `The thing transferred comes before the recipient “${right}”. Introduce that recipient with to.`,
          )
        : note(
            `In «${phrase}» il destinatario viene prima della cosa ricevuta. Ometti to.`,
            `In “${phrase}”, the recipient comes before the item received. Leave out to.`,
          )
    case 'used-to-vs-would':
      return (
        note(`«${phrase}» `, `“${phrase}” `) +
        (/would/.test(before)
          ? note(
              'descrive un’azione ripetuta. Dopo would usa la forma base.',
              'describes a repeated action. Use the base form after would.',
            )
          : /did/i.test(before)
            ? note(
                'contiene già did per il passato. Mantieni use alla forma base.',
                'already has did for past tense. Keep use in the base form.',
              )
            : note(
                'descrive uno stato passato. Used to regge l’infinito senza altre desinenze.',
                'describes a past state. Used to takes the base form.',
              ))
      )
    case 'reported-statements':
      if (a === 'were')
        return note(
          `«${word}» è plurale. Nel discorso indiretto are diventa were.`,
          `“${word}” is plural. In past reporting, are shifts to were.`,
        )
      if (a === 'had')
        return note(
          'Had already left colloca la partenza prima del resoconto.',
          'Had already left puts the departure before the report.',
        )
      return (
        note(`In «${phrase}» `, `In “${phrase}”, `) +
        (/\btold\b/i.test(phrase)
          ? note('told richiede subito il destinatario.', 'told takes a recipient immediately after it.')
          : note(
              'said introduce direttamente la proposizione con that.',
              'said directly introduces the that-clause.',
            ))
      )
    case 'reflexives':
      return (
        note(`La forma ${a} corrisponde a `, `The form ${a} matches `) +
        { myself: 'I', himself: 'he', yourself: 'you', themselves: 'they', ourselves: 'we', itself: 'it' }[a] +
        note(`. Il riferimento è al soggetto di «${phrase}».`, `. It refers back to the subject of “${phrase}”.`)
      )
    case 'articles-generic':
      if (lower === 'the')
        return note(
          `«${right}» identifica un referente già noto. The segnala quale.`,
          `“${right}” identifies a known referent. The signals which one.`,
        )
      if (lower === 'a' || lower === 'an')
        return note(
          `Il primo suono di ${head} è ${a === 'an' ? 'vocalico' : 'consonantico'}. Usa ${a}.`,
          `The first sound in ${head} is a ${a === 'an' ? 'vowel' : 'consonant'} sound. Use ${a}.`,
        )
      return note(
        `Il plurale ${a} senza articolo indica tutta la categoria.`,
        `The bare plural ${a} refers to the whole category.`,
      )
    case 'reason-result':
      return a === 'so'
        ? note(
            `So modifica direttamente ${head}. La proposizione introdotta da that esprime la conseguenza.`,
            `So directly modifies ${head}. The that-clause gives the result.`,
          )
        : note(
            `«${a} ${right}» contiene un nome. Such precede l’intero gruppo nominale.`,
            `“${a} ${right}” contains a noun. Such introduces the whole noun phrase.`,
          )
    case 'agreement-responses':
      return note(
        `«${word} ${a}» riprende la frase precedente. Metti ${a.split(' ')[0]} davanti al soggetto e conserva il tempo del primo verbo.`,
        `“${word} ${a}” echoes the previous statement. Put ${a.split(' ')[0]} before the subject and keep the original tense.`,
      )
    case 'other-another':
      if (lower === 'another')
        return note(
          `«${head}» è un altro elemento singolare. Another precede il nome.`,
          `“${head}” is one additional item. Another comes before the singular noun.`,
        )
      if (lower === 'others')
        return note(
          `Others sostituisce un nome plurale e fa da soggetto di ${head}.`,
          `Others stands for a plural noun and serves as the subject of ${head}.`,
        )
      return note(
        `Ci sono solo due elementi. The other identifica il secondo in «${phrase}».`,
        `There are just two items. The other identifies the remaining one in “${phrase}”.`,
      )
    case 'wish':
      return (
        note(`«${phrase}» `, `“${phrase}” `) +
        (/\bhad\b|'d\b/.test(phrase)
          ? note(
              'esprime rimpianto. Had regge il participio per immaginare un passato diverso.',
              'expresses regret. Had takes the past participle for an alternative past.',
            )
          : note(
              'esprime un desiderio presente. Il passato segnala distanza dalla realtà.',
              'expresses a present wish. Past tense marks distance from reality.',
            ))
      )
    case 'future-in-past':
      return (
        note(`In «${phrase}» `, `In “${phrase}”, `) +
        (/would/.test(left)
          ? note(
              'would presenta il futuro dal passato e regge la forma base.',
              'would expresses future from a past viewpoint and takes a base verb.',
            )
          : a.startsWith('to ')
            ? note(
                `l’espressione ${word} richiede un infinito con to.`,
                `the expression ending in ${word} takes a to-infinitive.`,
              )
            : note(
                `going to richiede be al passato concordato con ${left}.`,
                `going to needs past be agreeing with ${left}.`,
              ))
      )
    case 'causative':
      return ['fix', 'check'].includes(a)
        ? note(
            `«${word}» indica chi esegue il lavoro. Dopo la persona usa la forma base ${a}.`,
            `“${word}” identifies the person doing the work. Use bare ${a} after the person.`,
          )
        : note(
            `«${word}» riceve l’azione. Usa il participio ${a} per il servizio svolto.`,
            `“${word}” receives the action. The service performed takes the participle ${a}.`,
          )
    case 'concession':
      if (word.toLowerCase() === 'despite')
        return note(`Dopo despite usa la forma in -ing ${a}.`, `After despite use the -ing form ${a}.`)
      if (a === 'of')
        return note(
          `In spite of è una locuzione fissa davanti a «${right}».`,
          `In spite of is a fixed expression before “${right}”.`,
        )
      return note(
        `In «${phrase}» la subordinata richiede un verbo finito che concordi con il soggetto.`,
        `In “${phrase}”, the subordinate clause needs a finite verb agreeing with its subject.`,
      )
    case 'alternatives':
      return (
        note(`«${phrase}» introduce una condizione. `, `“${phrase}” introduces a condition. `) +
        (/^(agrees|rains)$/.test(a)
          ? note('Dopo unless il presente singolare prende -s.', 'After unless the singular present takes -s.')
          : a === 'unless'
            ? note('Unless equivale a if we do not in questa frase.', 'Unless means if we do not here.')
            : note(
                `La locuzione completa è ${
                  word === 'long' ? 'as long as' : word === 'condition' ? 'on condition that' : `${word} ${a}`
                }.`,
                `The complete expression is ${
                  word === 'long' ? 'as long as' : word === 'condition' ? 'on condition that' : `${word} ${a}`
                }.`,
              ))
      )
    case 'connectors':
    case 'linker-register': {
      const meaning = /Therefore|Consequently|Accordingly/i.test(a)
        ? note('una conseguenza', 'a consequence')
        : /Furthermore|Moreover/.test(a)
          ? note('un’aggiunta', 'an addition')
          : note('un contrasto', 'a contrast')
      return note(
        `«${a}» segnala ${meaning} rispetto a «${before.trim()}». La virgola separa il connettivo dalla nuova frase.`,
        `“${a}” signals ${meaning} relative to “${before.trim()}”. The comma sets the connector off from the new clause.`,
      )
    }
    case 'adjective-order': {
      const order = /^small wooden|^green|^black/.test(a)
        ? note('Il materiale resta vicino al nome.', 'Material stays close to the noun.')
        : a.startsWith('large') || a === 'small blue'
          ? note('La dimensione precede forma o colore.', 'Size comes before shape or colour.')
          : note('Il giudizio precede dimensione o età.', 'Opinion comes before size or age.')
      return `“${a} ${head}” · ${order}`
    }
    case 'it-cleft':
      return (
        note(`In «${phrase}» `, `In “${phrase}”, `) +
        (a === 'was'
          ? note('il soggetto di be è it al singolare.', 'the subject of be is singular it.')
          : a === 'who'
            ? note('who riprende la persona messa in evidenza.', 'who refers back to the person in focus.')
            : note(
                'that apre la proposizione che segue l’elemento in evidenza.',
                'that introduces the clause following the focused element.',
              ))
      )
    case 'wh-cleft':
      return note(
        `«${before.trim()}» è il soggetto. ${a} lo collega all’informazione in evidenza «${right}».`,
        `“${before.trim()}” is the subject. ${a} links it to the focus “${right}”.`,
      )
    case 'absolute-clause':
      return note(
        `«${left} ${a}» ha un soggetto proprio, senza un verbo finito. La principale viene dopo la virgola.`,
        `“${left} ${a}” has its own subject without a finite verb. The main clause follows the comma.`,
      )
    case 'nominalisation':
      return note(
        `La riformulazione di «${stem.split('→')[0].trim()}» richiede un nome che mantenga lo stesso evento. Usa ${a}.`,
        `Recasting “${stem.split('→')[0].trim()}” requires a noun preserving the event. Use ${a}.`,
      )
    case 'complex-np':
      return (
        note(`«${a}» completa il nome ${word} con `, `“${a}” completes the noun ${word} with `) +
        (a === 'that'
          ? note('una proposizione che esplicita il contenuto.', 'a clause specifying its content.')
          : a === 'submitted'
            ? note(
                'un participio passivo che abbrevia was submitted.',
                'a passive participle shortening was submitted.',
              )
            : a.startsWith('of')
              ? note('of seguito dalla forma in -ing.', 'of followed by an -ing form.')
              : note('un infinito che ne precisa il contenuto.', 'a to-infinitive specifying its content.'))
      )
    case 'unreal-time':
      return note(
        `Il passato ${a} dopo «${before.trim()}» indica che sarebbe già ora di agire. Non annuncia un evento futuro.`,
        `Past ${a} after “${before.trim()}” presents action as overdue. It does not announce a future event.`,
      )
    case 'ellipsis':
      return note(
        `«${a}» recupera il predicato della prima parte di «${before.trim()}». Conserva tempo e tipo di ausiliare adattandolo al nuovo soggetto.`,
        `“${a}” recovers the predicate from the first part of “${before.trim()}”. Retain the tense and auxiliary pattern while agreeing with the new subject.`,
      )
    case 'substitution':
      return a.startsWith('one')
        ? note(
            `«${a}» evita la ripetizione del nome ${a === 'ones' ? 'plurale' : 'singolare'}.`,
            `“${a}” avoids repeating the ${a === 'ones' ? 'plural' : 'singular'} noun.`,
          )
        : note(
            `«${a}» sostituisce una risposta ${a === 'not' ? 'negativa' : 'affermativa'} alla domanda «${before.split('?')[0]}?».`,
            `“${a}” replaces a ${a === 'not' ? 'negative' : 'positive'} answer to “${before.split('?')[0]}?”.`,
          )
    case 'fronting':
      return note(
        `«${b}» ha l’ordine neutro. In «${a}» il costituente richiesto va all’inizio e il soggetto resta prima del verbo.`,
        `“${b}” has neutral order. “${a}” moves the target phrase to the front while keeping the subject before the verb.`,
      )
    case 'concessive-fronting':
      return note(
        `Metti ${left} in apertura e conserva l’ordine soggetto-verbo in «${a}». Il senso è concessivo.`,
        `Front ${left} and keep subject before verb in “${a}”. The meaning is concessive.`,
      )
    case 'advanced-modals':
      return a.includes(' ') || a === 'annoyance'
        ? note(
            `«${before.trim()}» segnala ${
              {
                annoyance: 'irritazione',
                'a persistent habit': 'un’abitudine persistente',
                'persistent failure': 'ripetuti tentativi falliti',
              }[a]
            }.`,
            `“${before.trim()}” signals ${a}.`,
          )
        : note(
            `In «${phrase}» will o would richiede la forma base ${a}.`,
            `In “${phrase}”, will or would requires bare ${a}.`,
          )
    case 'duration':
      return a === 'since'
        ? note(
            `«${right}» indica da quando parte il conteggio. Since introduce il punto di partenza.`,
            `“${right}” tells us when the period began. Since introduces that starting point.`,
          )
        : note(
            `«${right}» risponde a “per quanto tempo?”. Usa for per la durata.`,
            `“${right}” answers “how long?”. Use for to give the duration.`,
          )
    case 'verb-preposition':
    case 'noun-preposition':
    case 'dependent-prepositions':
      return note(
        `Memorizza «${word} ${a}» come unità. Qui ${a} introduce «${right}». Con ${b} cambieresti la costruzione.`,
        `Learn “${word} ${a}” as a unit. Here ${a} introduces “${right}”. Substituting ${b} changes the construction.`,
      )
    case 'relative-basic':
    case 'relative-preposition':
    case 'bound-relatives':
    case 'nondefining-relative':
      if (lower === 'whose')
        return note(
          `«${head}» appartiene alla persona già menzionata. Whose esprime questo rapporto.`,
          `“${head}” belongs to the person already mentioned. Whose expresses that relationship.`,
        )
      return note(
        `In «${phrase}», ${a} riprende ${a === 'which' ? 'un antecedente non personale' : 'una persona o un gruppo di persone'}${a === 'whom' ? ` dopo la preposizione ${word}` : ''}.`,
        `In “${phrase}”, ${a} refers back to ${a === 'which' ? 'a non-personal antecedent' : 'a person or group of people'}${a === 'whom' ? ` after the preposition ${word}` : ''}.`,
      )
    case 'movement':
      return note(
        `Con «${right}» il movimento ${
          {
            into: 'porta all’interno',
            through: 'attraversa uno spazio interno da un’estremità all’altra',
            along: 'segue il percorso',
            across: 'va da un lato all’altro',
          }[a]
        }. Usa ${a}.`,
        `With “${right}”, the movement ${
          {
            into: 'takes you inside',
            through: 'passes through an enclosed space from end to end',
            along: 'follows the route',
            across: 'goes from one side to the other',
          }[a]
        }. Use ${a}.`,
      )
    case 'place-at-in':
      return a === 'at'
        ? note(
            `«${right}» è un punto di incontro o di attesa. At indica la posizione, into un movimento verso l’interno.`,
            `“${right}” is a meeting or waiting point. At gives a location, while into would describe movement inside.`,
          )
        : note(
            `«${right}» è lo spazio in cui ci si trova. In indica la posizione al suo interno.`,
            `“${right}” is the area or space containing someone. In locates them inside it.`,
          )
    case 'participles':
    case 'present-perfect':
    case 'recent-results':
    case 'past-perfect':
    case 'basic-passive':
    case 'perfect-participle':
    case 'past-reporting':
      if (a.startsWith('to have'))
        return note(
          `«${phrase}» colloca il fatto prima del resoconto. To have introduce l’infinito perfetto.`,
          `“${phrase}” places the event before the report. To have introduces a perfect infinitive.`,
        )
      if (!a.includes(' '))
        return note(
          `La costruzione «${phrase}» richiede il participio passato «${a}». «${b}» non può svolgere questa funzione qui.`,
          `The construction “${phrase}” requires the past participle “${a}”. “${b}” cannot fill that role here.`,
        )
      break
    case 'get-used-to':
    case 'adjective-preposition':
      return note(
        `In «${left}» ${word} è una preposizione. Il verbo che segue prende -ing, quindi «${a}».`,
        `In “${left}”, ${word} is a preposition. Follow it with the -ing form “${a}”.`,
      )
    case 'purpose':
      return note(
        `Per quale scopo? «${a} ${right}» risponde con to seguito dal verbo alla forma base.`,
        `What was the aim? “${a} ${right}” gives the purpose with to followed by a base verb.`,
      )
    case 'requests':
    case 'advice':
    case 'possibility':
    case 'will':
    case 'mandative':
      return note(
        `In «${phrase}» la costruzione richiede la forma base «${a}». ${rule}`,
        `In “${phrase}”, the construction calls for the base form “${a}”. ${rule}`,
      )
    case 'negative-inversion':
      return note(
        `«${left}» in apertura sposta l’ausiliare ${a.split(' ')[0]} davanti al soggetto. «${b}» mantiene l’ordine dichiarativo.`,
        `Fronting “${left}” puts ${a.split(' ')[0]} before the subject. “${b}” keeps ordinary statement order.`,
      )
    case 'conditional-inversion':
      return (
        note('Ripristina if per controllare la forma. ', 'Put if back to check the form. ') +
        stem
          .replace('___', a)
          .replace(/^Had (\S+) /, 'If $1 had ')
          .replace(/^Should (the \S+|\S+) /, 'If $1 should ')
          .replace(/^Were (\S+) /, 'If $1 were ')
      )
    case 'reported-questions':
    case 'indirect-questions':
    case 'noun-clauses':
      return note(
        `«${a}» è una subordinata. Il soggetto precede il verbo, anche se la frase che la contiene è una domanda.`,
        `“${a}” is an embedded clause. Its subject comes before its verb, even when the whole sentence is a question.`,
      )
    case 'contrast':
      return lower === 'although'
        ? note(
            `Dopo although trovi una frase con soggetto e verbo, «${right}…». Despite richiederebbe una costruzione nominale.`,
            `Although introduces a clause with a subject and verb, “${right}…”. Despite would need a nominal complement.`,
          )
        : note(
            `«${right}» può seguire la preposizione despite. Although richiederebbe una proposizione.`,
            `“${right}” can follow the preposition despite. Although would require a clause.`,
          )
    case 'tags':
      return note(
        `La coda «${a}» riprende soggetto e ausiliare della frase, invertendo il segno da ${a.includes("n't") ? 'positivo a negativo' : 'negativo a positivo'}.`,
        `The tag “${a}” matches the subject and auxiliary, switching from ${a.includes("n't") ? 'positive to negative' : 'negative to positive'}.`,
      )
    case 'deduction':
      return note(
        `L’indizio «${before.trim()}» rende la conclusione ${a === 'must' ? 'molto probabile' : 'incompatibile con i fatti'}. Usa ${a}.`,
        `The clue “${before.trim()}” makes the conclusion ${a === 'must' ? 'very likely' : 'inconsistent with the facts'}. Use ${a}.`,
      )
    case 'prohibition':
      return /^must/.test(a)
        ? note(
            `«${phrase}» vieta l’azione. «${b}» la renderebbe facoltativa.`,
            `“${phrase}” forbids the action. “${b}” would make it optional.`,
          )
        : note(
            `«${phrase}» lascia la scelta. «${b}» introdurrebbe un divieto.`,
            `“${phrase}” leaves a choice. “${b}” would introduce a ban.`,
          )
    case 'reciprocal':
      return a === 'themselves'
        ? note(
            `«${left}» descrive un’azione che ciascuno compie su di sé. Each other la renderebbe reciproca.`,
            `With “${left}”, each person acts on themselves. Each other would make it mutual.`,
          )
        : note(
            `«${left}» descrive uno scambio tra persone. Each other collega chi agisce all’altra persona.`,
            `“${left}” describes an exchange. Each other links each person’s action to the other person.`,
          )
    case 'phrasal-intro':
    case 'phrasal-transitivity':
      if (a === 'took off')
        return note(
          'Il soggetto è l’aereo. Take off significa decollare e non richiede un oggetto.',
          'The plane is the subject. Take off means to leave the ground and takes no object here.',
        )
      if (/\b(it|them)\b/i.test(a))
        return note(
          `In «${a}» il pronome va tra il verbo e la particella. In «${b}» la posizione cambia.`,
          `In “${a}”, the pronoun goes between the verb and the particle. “${b}” moves it out of that position.`,
        )
      break
    case 'extraposition':
      return note(
        `«${right}» ha bisogno di un soggetto. It occupa quel posto e anticipa il contenuto espresso più avanti.`,
        `“${right}” needs a subject. It fills that slot and points forward to the content clause.`,
      )
    case 'adverb-position':
      if (a === 'put it down')
        return note(
          'Down è una particella. Inserisci il pronome it fra put e down.',
          'Down is a particle. Place the pronoun it between put and down.',
        )
      return note(
        `In «${a}» il complemento it segue il verbo senza interruzione. L’avverbio viene dopo.`,
        `In “${a}”, keep the object it next to the verb. Put the adverb after the object.`,
      )
    case 'modal-nuance':
      return /needn't/i.test(stem.replace('___', a))
        ? note(
            `«${a}» completa needn’t have + participio. L’azione è avvenuta anche se era superflua.`,
            `“${a}” fits the needn’t have + participle pattern. The action happened even though it was unnecessary.`,
          )
        : note(
            `Dopo didn’t need usa l’infinito «${a}». Non sappiamo se l’azione sia stata compiuta.`,
            `After didn’t need, use the infinitive “${a}”. This leaves open whether the action took place.`,
          )
  }
  throw Error(`Missing targeted feedback for ${slug} · ${stem}`)
}
