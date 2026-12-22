import { homedir } from 'node:os'
import { join } from 'node:path'
export const privateDir = join(homedir(), '.local', 'share', 'polyglotta', 'studio')
