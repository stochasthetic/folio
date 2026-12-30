import { useSyncExternalStore } from 'react'
import { ledger, subscribe, snapshot } from './sync'

const dictionary: Record<string, [string, string]> = {
  Home: ['होम', 'मुख्य'],
  History: ['इतिहास', 'इतिहास'],
  Reports: ['रिपोर्ट', 'अहवाल'],
  Planner: ['योजना', 'नियोजन'],
  Portfolio: ['निवेश', 'गुंतवणूक'],
  Budgets: ['बजट', 'बजेट'],
  Accounts: ['खाते', 'खाती'],
  Tools: ['उपकरण', 'साधने'],
  Settings: ['सेटिंग्स', 'सेटिंग्ज'],
  More: ['और', 'आणखी'],
  expense: ['खर्च', 'खर्च'],
  income: ['आय', 'उत्पन्न'],
  transfer: ['ट्रांसफ़र', 'हस्तांतरण'],
  Amount: ['राशि', 'रक्कम'],
  Category: ['श्रेणी', 'वर्ग'],
  Account: ['खाता', 'खाते'],
  'Description / Notes': ['विवरण / नोट्स', 'तपशील / नोंदी'],
  'Person / Payee': ['व्यक्ति / प्राप्तकर्ता', 'व्यक्ती / प्राप्तकर्ता'],
  'Place / Venue': ['स्थान', 'ठिकाण'],
  'To account': ['प्राप्तकर्ता खाता', 'प्राप्तकर्त्याचे खाते'],
  'Save Transaction': ['लेनदेन सहेजें', 'व्यवहार जतन करा'],
  'Update Transaction': ['बदलाव सहेजें', 'बदल जतन करा'],
  'Edit Transaction': ['लेनदेन बदलें', 'व्यवहार बदला'],
  'Record Financial Flow': ['नया लेनदेन', 'नवीन व्यवहार'],
  'Add transaction': ['लेनदेन जोड़ें', 'व्यवहार जोडा'],
  Record: ['जोड़ें', 'नोंदवा'],
  'Pinned shortcut': ['पसंदीदा शॉर्टकट', 'पिन केलेला शॉर्टकट'],
}
export const language = () => ledger.getItem('folio_language') || 'en-IN'
export function useLanguage() {
  useSyncExternalStore(subscribe, snapshot)
  const code = language()
  return (key: string) => (code === 'en-IN' ? key : dictionary[key]?.[code === 'hi-IN' ? 0 : 1] || key)
}
