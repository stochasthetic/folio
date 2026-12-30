type Data = Record<string,string>
type Changes = Record<string,[number,number,string] | null>
export function delta(base:Data,data:Data): Changes
export function applyDelta(base:Data,changes:Changes): Data
