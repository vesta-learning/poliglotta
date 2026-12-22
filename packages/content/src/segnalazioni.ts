export interface Segnalazione {
  gravita: 'errore' | 'avviso'
  dove: string
  messaggio: string
}

export const errore = (dove: string, messaggio: string): Segnalazione =>
  ({ gravita: 'errore', dove, messaggio })

export const avviso = (dove: string, messaggio: string): Segnalazione =>
  ({ gravita: 'avviso', dove, messaggio })
