import {worldSuffix} from './worldIdentity';
import {arrange} from './layout';
import i18n,{localized} from './i18n';
import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import type { Agent, Relationship, Mode } from './model';
import { evidenceTypes, relationTypes } from './model';

interface Props {
  nodes: Agent[]; edges: Relationship[]; mode: Mode; lang: string; selected: string;
  activeEdge: string; revision: number; camera: { action: string; sequence: number };
  onNode: (id: string) => void; onEdge: (id: string) => void; onOpen: (id: string) => void;
}
interface Point extends d3.SimulationNodeDatum { agent: Agent; x: number; y: number }
interface LabelBox {left:number;right:number;top:number;bottom:number}
interface Link { source: Point; target: Point; record: Relationship; bend: number }


const labelBaseline=66;
const labelFontSize=19;
const suffixScale=.7;
const labelGap=5;
const labelFont='Arial, "Microsoft YaHei", sans-serif';

export function Graph(props: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const live = useRef(props);
  live.current = props;
  const previous = useRef({mode:"",revision:-1,center:""});
  const positions = useRef(new Map<string,{x:number;y:number;fx?:number|null;fy?:number|null}>());
  const controls = useRef<(action: string) => void>(() => {});
  const labels = useRef(() => {});
  const paint = useRef(() => {});
  const { nodes, edges, mode, revision } = props;
  useEffect(() => {
    const svg = d3.select(ref.current!);
    const center=mode==="ego"?live.current.selected:"";
    const fresh=previous.current.center!==center || previous.current.mode!==mode || previous.current.revision!==revision;
    if(fresh)positions.current.clear();
    previous.current={mode,revision,center};
    const stage=svg.selectAll<SVGGElement,number>('g.stage').data([0]).join('g').attr('class','stage');
    const group=(key:string)=>stage.selectAll<SVGGElement,number>('g.'+key).data([0]).join('g').attr('class',key);
    let viewport=[900,500];
    let autoFit=fresh;
    const layoutLanguage=live.current.lang;
    function measure(){
      const rect=svg.node()!.getBoundingClientRect();
      viewport=[Math.max(1,rect.width),Math.max(1,rect.height)];
      svg.attr('viewBox','0 0 '+viewport.join(' '));
    }
    measure();
    const aspect=mode==='dual'?1:Math.max(1,Math.min(1.45,Math.sqrt(viewport[0]/viewport[1])));
    const points:Point[]=arrange(nodes,edges,mode==="ego"&&!center?"force":mode).map(p=>({...p,x:p.x*aspect,...(mode==='force'?positions.current.get(p.agent.id):{})}));
    let scale=d3.zoomTransform(svg.node()!).k;
    const zoom = d3.zoom<SVGSVGElement, unknown>().extent(()=>[[0,0],[viewport[0],viewport[1]]] as [[number,number],[number,number]]).scaleExtent([0.025, 8])
      .on('zoom', event => {if(event.sourceEvent)autoFit=false;stage.attr('transform', event.transform.toString());if(scale!==event.transform.k)updateLabelsAtScale(event.transform.k);});
    svg.call(zoom).on('dblclick.zoom', null);
    function fit(){
      const box=stage.node()?.getBBox();
      if(!box || !box.width)return;
      const k=Math.max(.025,Math.min(2,(viewport[0]-76)/(box.width+12),(viewport[1]-88)/(box.height+12)));
      svg.call(zoom.transform,d3.zoomIdentity.translate(viewport[0]/2-18,viewport[1]/2).scale(k).translate(-box.x-box.width/2,-box.y-box.height/2));
    }
    controls.current = action => {
      if(action==='fit'||action==='reset'){autoFit=true;fit();return;}
      autoFit=false;
      const motion = svg.transition().duration(180);
      motion.call(zoom.scaleBy, action === 'in' ? 1.25 : 0.8);
    };
    const worlds=group('worlds');
    worlds.selectAll('*').remove();
    if(mode==='dual' && points.length){
      const top=Math.min(...points.map(p=>p.y))-80;
      for(const side of ['alpha','omega'] as const){
        const half=points.filter(p=>p.agent.world===side);
        if(!half.length)continue;
        const [left,right]=d3.extent(half,p=>p.x) as [number,number];
        const bottom=d3.max(half,p=>p.y)!;
        const section=worlds.append('g').attr('data-world',side);
        section.append('rect').attr('class','world-region')
          .attr('x',left-64).attr('y',top-28).attr('rx',18)
          .attr('width',right-left+128).attr('height',bottom-top+116);
        section.append('text').datum(side+'Earth').attr('class','world-label')
          .attr('x',(left+right)/2).attr('y',top);
      }
    }
    const order=new Map<string,number>();
    const byId = new Map(points.map(point=>[point.agent.id,point]));
    const links: Link[] = [];
    for (const record of edges) {
      const source = byId.get(record.sourceAgentId);
      const target = byId.get(record.targetAgentId);
      if (!source || !target) continue;
      const key = [source.agent.id,target.agent.id].sort().join('/');
      const index = order.get(key) ?? 0;
      order.set(key,index+1);
      const orientation = source.agent.id <= target.agent.id ? 1 : -1;
      links.push({source,target,record,bend:(index ? (index%2 ? 1 : -1)*Math.ceil(index/2)*0.32 : 0.07)*orientation});
    }
    const defs=svg.selectAll<SVGDefsElement,number>('defs').data([0]).join('defs');
    defs.selectAll('*').remove();
    for (const [key, color] of Object.entries(relationTypes)) {
      defs.append('marker').attr('id','arrow-'+key).attr('viewBox','0 -4 8 8').attr('refX',7)
        .attr('markerWidth',6).attr('markerHeight',6).attr('orient','auto').append('path').attr('fill',color).attr('d','M0,-4L8,0L0,4');
    }
    points.forEach((point,i)=>defs.append('clipPath').attr('id','portrait-'+i).append('circle').attr('r',35));
    const edge = group('edges').selectAll<SVGGElement,Link>('g').data(links,d=>d.record.id).join('g').attr('class','graph-edge')
      .attr('role','button').attr('tabindex',0)
      .attr('aria-label',d=>localized(d.record.title,live.current.lang,d.record.originalLanguage))
      .on('click',(_,d)=>live.current.onEdge(d.record.id))
      .on('keydown',(event,d)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();live.current.onEdge(d.record.id);}});
    edge.selectAll<SVGPathElement,Link>('path.edge-ink').data(d=>[d]).join('path').attr('class','edge-ink').attr('fill','none')
      .attr('stroke',d=>relationTypes[d.record.relationshipType])
      .attr('stroke-dasharray',d=>d.record.verificationStatus==='demo'?'5 5':evidenceTypes[d.record.evidenceLevel])
      .attr('marker-end',d=>d.record.directional?'url(#arrow-'+d.record.relationshipType+')':null);
    edge.selectAll<SVGPathElement,Link>('path.edge-hit').data(d=>[d]).join('path').attr('class','edge-hit').attr('fill','none').attr('stroke','transparent').attr('stroke-width',17);
    edge.selectAll<SVGTitleElement,Link>('title').data(d=>[d]).join('title').text(d=>localized(d.record.title,live.current.lang,d.record.originalLanguage));
    const node = group('nodes').selectAll<SVGGElement, Point>('g').data(points,d=>d.agent.id).join('g').attr('class','graph-node').attr('data-world',d=>d.agent.world)
      .attr('role','button').attr('tabindex',0).attr('aria-label',d=>localized(d.agent.name,live.current.lang,d.agent.originalLanguage)+' '+i18n.t(d.agent.world))
      .on('click',(_,d)=>live.current.onNode(d.agent.id))
      .on('dblclick',(_,d)=>live.current.onOpen(d.agent.id))
      .on('keydown',(event,d)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();live.current.onNode(d.agent.id);}});
    node.selectAll<SVGCircleElement,Point>('circle.node-halo').data(d=>[d]).join('circle').attr('class','node-halo').attr('r',47);
    node.selectAll<SVGCircleElement,Point>('circle.node-ring').data(d=>[d]).join('circle').attr('class','node-ring').attr('r',39);
    node.selectAll<SVGImageElement,Point>('image').data(d=>[d]).join('image').attr('href',d=>import.meta.env.BASE_URL+d.agent.portrait).attr('x',-35).attr('y',-35)
      .attr('width',70).attr('height',70).attr('clip-path',(_,i)=>'url(#portrait-'+i+')');
    const nameLabel=node.selectAll<SVGTextElement,Point>('text.node-name').data(d=>[d]).join('text')
      .attr('y',labelBaseline).attr('class','node-name').attr('aria-hidden','true').style('font-family',labelFont);
    const nameText=nameLabel.selectAll<SVGTSpanElement,Point>('.node-name-text').data(d=>[d])
      .join('tspan').attr('class','node-name-text');
    const suffix=nameLabel.selectAll<SVGTSpanElement,Point>('.node-world-suffix').data(d=>[d])
      .join('tspan').attr('class','node-world-suffix').style('font-size',suffixScale+'em').text(d=>worldSuffix[d.agent.world]);
    const tooltip=node.selectAll<SVGTitleElement,Point>('title').data(d=>[d]).join('title');
    const measureText=document.createElement('canvas').getContext('2d')!;
    const widths=new Map<string,number>();
    let hovered='',keyboardFocus='';
    let selectedLabels=new Set<string>();
    let dense=false;
    let activeLabelSize=labelFontSize;
    const displayName=(d:Point)=>localized(d.agent.name,live.current.lang,d.agent.originalLanguage)
      .toLocaleUpperCase(live.current.lang);

    function placeLabels(){
      const priority=(d:Point)=>d.agent.id===keyboardFocus?3:d.agent.id===hovered?2:selectedLabels.has(d.agent.id)?1:0;
      const candidates=points.filter(d=>!dense||priority(d)>0).sort((a,b)=>priority(b)-priority(a));
      const visible=new Set<string>();
      const boxes:LabelBox[]=[];
      const padding=3/scale;
      for(const point of candidates){
        const width=(widths.get(point.agent.id)??0)*activeLabelSize/labelFontSize+labelGap/scale;
        const half=width/2+padding;
        const box={left:point.x-half,right:point.x+half,
          top:point.y+labelBaseline-activeLabelSize-padding,bottom:point.y+labelBaseline+activeLabelSize*.25+padding};
        if(boxes.some(other=>box.left<other.right&&box.right>other.left&&box.top<other.bottom&&box.bottom>other.top))continue;
        boxes.push(box);
        visible.add(point.agent.id);
      }
      nameLabel.classed('label-hidden',d=>!visible.has(d.agent.id));
    }
    function updateLabelsAtScale(k:number){
      scale=k;
      dense=points.length>18 && k<(mode==='dual'?.35:.5);
      activeLabelSize=Math.max(labelFontSize,10/k);
      svg.classed('dense',dense)
        .style('--node-font',activeLabelSize+'px')
        .style('--world-font',Math.max(15,13/k)+'px');
      suffix.attr('dx',labelGap/k);
      placeLabels();
    }
    node.on('pointerenter.labels',(_,d)=>{hovered=d.agent.id;placeLabels();})
      .on('pointerleave.labels',()=>{hovered='';placeLabels();})
      .on('focus.labels',(_,d)=>{keyboardFocus=d.agent.id;placeLabels();})
      .on('blur.labels',()=>{keyboardFocus='';placeLabels();});
    labels.current = () => {
      node.attr('aria-label',d=>localized(d.agent.name,live.current.lang,d.agent.originalLanguage)+' '+i18n.t(d.agent.world));
      node.attr('aria-description',d=>d.agent.world==='omega'?i18n.t('worldUnverified'):null);
      nameText.text(displayName);
      tooltip.text(d=>localized(d.agent.name,live.current.lang,d.agent.originalLanguage)+' · '+i18n.t(d.agent.world+'Earth'));
      measureText.font='bold '+labelFontSize*suffixScale+'px '+labelFont;
      const suffixWidths={alpha:measureText.measureText(worldSuffix.alpha).width,
        omega:measureText.measureText(worldSuffix.omega).width};
      measureText.font='bold '+labelFontSize+'px '+labelFont;
      for(const point of points)widths.set(point.agent.id,
        measureText.measureText(displayName(point)).width+suffixWidths[point.agent.world]);
      placeLabels();
      edge.attr('aria-label',d=>localized(d.record.title,live.current.lang,d.record.originalLanguage));
      edge.select('title').text(d=>localized(d.record.title,live.current.lang,d.record.originalLanguage));
      stage.selectAll<SVGTextElement,string>('.world-label').text(d=>i18n.t(d));
    };
    labels.current();
    function draw() {
      node.attr('transform',d=>'translate('+d.x+','+d.y+')');
      placeLabels();
      edge.selectAll<SVGPathElement,Link>('path').attr('d',d=>{
        const dx=d.target.x-d.source.x, dy=d.target.y-d.source.y;
        const length=Math.hypot(dx,dy)||1;
        const ux=dx/length, uy=dy/length;
        const trim=Math.min(43,length*.32);
        return 'M'+(d.source.x+ux*trim)+','+(d.source.y+uy*trim)+' Q'+((d.source.x+d.target.x)/2-dy*d.bend)+','+((d.source.y+d.target.y)/2+dx*d.bend)+' '+(d.target.x-ux*trim)+','+(d.target.y-uy*trim);
      });
    }
    paint.current = () => {
      const {selected,activeEdge}=live.current;
      const active = links.find(link=>link.record.id===activeEdge);
      const focused = new Set(active ? [active.source.agent.id,active.target.agent.id] : [selected]);
      if (!active) links.forEach(link=>{
        if(link.source.agent.id===selected) focused.add(link.target.agent.id);
        if(link.target.agent.id===selected) focused.add(link.source.agent.id);
      });
      const hasSelection = byId.has(selected) || Boolean(active);
      selectedLabels=active?focused:new Set([selected]);
      node.each(function(d){if(this===document.activeElement)keyboardFocus=d.agent.id;});
      placeLabels();
      node.classed('selected',d=>active?focused.has(d.agent.id):d.agent.id===selected)
        .classed('dim',d=>hasSelection&&!focused.has(d.agent.id));
      edge.classed('selected',d=>d.record.id===activeEdge)
        .classed('dim',d=>hasSelection&&(active?d!==active:d.source.agent.id!==selected&&d.target.agent.id!==selected));
    };
    draw();
    updateLabelsAtScale(d3.zoomTransform(svg.node()!).k);
    paint.current();
    if(fresh || !stage.attr('transform'))fit();
    const observer=new ResizeObserver(measure);
    observer.observe(svg.node()!);
    function cleanup(){observer.disconnect();svg.interrupt().on('.zoom',null);node.on('.drag',null).on('.labels',null);}
    node.on('.drag',null);
    if(mode!=='force')return cleanup;
    const starting = new Map(points.map(point=>[point.agent.id,{x:point.x,y:point.y}]));
    const simulation = d3.forceSimulation(points).alpha(.42).alphaDecay(.075).velocityDecay(.55)
      .force('x',d3.forceX<Point>(d=>starting.get(d.agent.id)!.x).strength(.32))
      .force('y',d3.forceY<Point>(d=>starting.get(d.agent.id)!.y).strength(.32))
      .force('collision',d3.forceCollide(65+Math.min(20,Math.sqrt(points.length))))
      .force('links',d3.forceLink<Point,Link>(links).distance(190).strength(.09)).on('tick',draw).on('end',()=>{if(autoFit && live.current.lang===layoutLanguage)fit();});
    node.call(d3.drag<SVGGElement,Point>().clickDistance(5)
      .on('start',(event,d)=>{autoFit=false;if(!event.active)simulation.alphaTarget(.16).restart();d.fx=d.x;d.fy=d.y;})
      .on('drag',(event,d)=>{d.fx=event.x;d.fy=event.y;})
      .on('end',event=>{if(!event.active)simulation.alphaTarget(0);}));
    return ()=>{simulation.stop();for(const p of points)positions.current.set(p.agent.id,{x:p.x,y:p.y,fx:p.fx,fy:p.fy});cleanup();};
  },[nodes,edges,mode,revision]);
  useEffect(()=>labels.current(),[props.lang]);
  useEffect(()=>paint.current(),[props.selected,props.activeEdge,nodes,edges,mode,revision]);
  useEffect(()=>{if(props.camera.sequence) controls.current(props.camera.action);},[props.camera]);
  return <svg className="graph-svg" ref={ref} viewBox="0 0 900 500" aria-label={i18n.t('graphLabel')} />;
}
