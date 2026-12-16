import type {Agent,Mode,Relationship} from './model';
export function arrange(nodes:Agent[],edges:Relationship[],mode:Mode) {
  const spacing=142+Math.min(32,Math.sqrt(nodes.length)*3);
  const counts={alpha:0,omega:0};
  for(const a of nodes)counts[a.world]++;
  const width=Math.ceil(Math.sqrt(Math.max(counts.alpha,counts.omega)))*spacing;
  const seen={alpha:0,omega:0};
  const center=nodes[0]?.id;
  const direct=new Set(edges.flatMap(e=>e.sourceAgentId===center?[e.targetAgentId]:e.targetAgentId===center?[e.sourceAgentId]:[]));
  const inner=nodes.slice(1).filter(a=>direct.has(a.id)).length;
  const innerRadius=Math.max(spacing,inner*spacing/(2*Math.PI));
  const rings=[0,0];
  return nodes.map((agent,index)=>{
    let x=0,y=0;
    if(mode==='ego' && index){
      const ring=direct.has(agent.id)?0:1;
      const count=ring?nodes.length-inner-1:inner;
      const radius=ring?Math.max(innerRadius+spacing,count*spacing/(2*Math.PI)):innerRadius;
      const angle=2*Math.PI*rings[ring]++/count;
      x=radius*Math.cos(angle);y=radius*Math.sin(angle);
    } else if(mode==='dual'){
      const i=seen[agent.world]++;
      const cols=Math.ceil(Math.sqrt(counts[agent.world]));
      x=(agent.world==='alpha'?-1:1)*(width+spacing*.35)/2+(i%cols-(cols-1)/2)*spacing;
      y=(Math.floor(i/cols)-(Math.ceil(counts[agent.world]/cols)-1)/2)*spacing;
    } else if(mode==='force'){
      const radius=spacing*Math.sqrt(index)*.88, angle=index*Math.PI*(3-Math.sqrt(5));
      x=radius*Math.cos(angle);y=radius*Math.sin(angle);
    }
    return {agent,x,y};
  });
}