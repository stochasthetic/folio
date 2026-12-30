import type {Transaction} from '../src/lib/types.ts'
export function insights(rows: Transaction[], options:{currency:string,from:string,to:string,search?:string,category?:string}):{
  currency:string,from:string,to:string,count:number,excluded:number,income:number,expenses:number,
  months:{month:string,income:number,expenses:number,net:number}[]
}
