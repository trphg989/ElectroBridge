export const LIMITS: Readonly<{sourceBytes:number;hexChars:number;flashBytes:number;timeoutMs:number}>
export function validateHex(hex:string):number
export function createCompiler(makeWorker:()=>Worker, timeoutMs?:number):{
 compile(source:string):Promise<{hex:string;flashBytes:number;validatedHexBytes:number;sram:{used:number;limit:number;remaining:number;warning:'normal'|'warning'|'critical'}}>
 cancel():void
}
