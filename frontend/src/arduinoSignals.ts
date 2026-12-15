export const PWM_PINS = [3,5,6,9,10,11] as const
export type Drive = 'auto'|'low'|'high'
export type Edge = {cycle:number; level:boolean}
export class SignalTrace {
  private edges:Edge[]=[]
  private level=false
  private since=0
  reset(cycle:number,level:boolean){this.edges=[{cycle,level}];this.level=level;this.since=cycle}
  record(cycle:number,level:boolean){
    if(!this.edges.length){this.reset(cycle,level);return}
    if(level===this.level)return
    this.level=level;this.since=cycle
    if(this.edges[this.edges.length-1].cycle===cycle)this.edges.pop()
    this.edges.push({cycle,level});if(this.edges.length>128)this.edges.shift()
  }
  measure(now:number,clock:number){
    const edges=this.edges.slice();let period=0,high=0
    for(let i=edges.length-1;i>=2;i--){
      if(edges[i].level&& !edges[i-1].level&&edges[i-2].level){period=edges[i].cycle-edges[i-2].cycle;high=edges[i-1].cycle-edges[i-2].cycle;break}
    }
    const age=now-this.since
    if(period>0&&high>0&&high<period&&age<=Math.max(3*period,clock/20))return {kind:'pulse' as const,duty:high/period,hz:clock/period,edges}
    if(age>=clock/10)return {kind:'steady' as const,duty:this.level?1:0,hz:null,edges}
    return {kind:'pending' as const,duty:null,hz:null,edges}
  }
}
