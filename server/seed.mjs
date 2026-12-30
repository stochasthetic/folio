// One-time initialization. Refuse to replace an existing revision.
import { open, inspect, save, checkpoint } from './folio.mjs'
import { text } from 'node:stream/consumers'
if (!process.env.FOLIO_DIR || process.stdin.isTTY) throw Error('Supply FOLIO_DIR and a recovery stream')
const db = open(process.env.FOLIO_DIR)
const data = inspect(await text(process.stdin))
if (!JSON.parse(data.folio_transactions).length) throw Error('Empty ledger')
save(db, '', data)
process.stdout.write(checkpoint(db))
