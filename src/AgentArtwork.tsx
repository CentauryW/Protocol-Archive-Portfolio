import type {CSSProperties} from 'react';
import type {Agent} from './model';
import {gameById,gameCatalog} from './data';
import {imagePath} from './game';
import frames from './data/game/framing.json';
import bounds from './data/game/artwork-bounds.json';
import wordmarks from './data/game/wordmark-framing.json';

type Framing = {scale:number;offsetX:number;offsetY:number};
type CompactFraming = Partial<Framing> & {anchorY?:number; markCoverage?:number};
const framing: Record<string,{color:string;bust:Framing;card?:Framing;compact?:CompactFraming;dossier?:Framing}> = frames;
const artworkBounds: Record<string,readonly number[]> = bounds;
type Wordmark = typeof wordmarks.default;
const wordmarkOverrides: Record<string,Partial<Wordmark>> = wordmarks.overrides;
const defaultBust = {scale:1,offsetX:50,offsetY:24};
const defaultFull = {scale:1,offsetX:0,offsetY:0};

function wordmarkStyle(full:readonly number[],mark:Wordmark){
  const [fullWidth,fullHeight,left,top,right,bottom]=full;
  return {
    '--portrait-ratio':fullWidth/fullHeight,
    '--portrait-center-x':(left+right-fullWidth)/(2*fullWidth),
    '--portrait-bottom-inset':1-bottom/fullHeight,
    '--mark-scale':((bottom-top)/fullHeight)/(mark.bottom-mark.top),
    '--mark-shift-x':-mark.centerX*100+'%',
    '--mark-shift-y':-mark.bottom*100+'%',
  };
}

export function AgentArtwork({agent,view,alt=''}:{agent:Agent;view:'card'|'compact'|'dossier';alt?:string}){
  const game=gameById.get(agent.canonicalAgentId);
  const frame=framing[agent.canonicalAgentId];
  const bust=game && imagePath(gameCatalog,game,'bust');
  const full=view==='dossier' && agent.artwork;
  const mode=full?'full':bust?'bust':'icon';
  const compact = view==='compact' && !!bust;
  const bustPosition = frame?.bust ?? defaultBust;
  const position = full ? frame?.dossier ?? defaultFull :
    view==='card' ? frame?.card ?? bustPosition : compact ? {...bustPosition,...frame?.compact} : bustPosition;
  const fullBounds=full&&artworkBounds[full];
  const aligned=Boolean(fullBounds&&agent.background);
  const wordmark={...wordmarks.default,...wordmarkOverrides[agent.canonicalAgentId]};
  const style={
    '--agent-tone':frame?.color??'#536773',
    '--agent-scale':position.scale,
    '--agent-x':position.offsetX+'%',
    '--agent-y':position.offsetY+'%',
    ...(aligned&&fullBounds&&wordmarkStyle(fullBounds,wordmark)),
    ...(compact&&{
      '--compact-head': (frame?.compact?.anchorY ?? 24)+'%',
      '--compact-mark-coverage': (frame?.compact?.markCoverage ?? 60)+'cqw',
      '--compact-mark-height': 1.04/(wordmark.bottom-wordmark.top),
      '--compact-mark-shift-x': -wordmark.centerX*100+'%',
      '--compact-mark-shift-y': -(wordmark.top+wordmark.bottom)*50+'%',
    }),
  } as CSSProperties;
  return <div className={`agent-art agent-art--${view} agent-art--${mode}`} style={style}>
    {view!=='card'&&agent.background&&<img className={aligned?'agent-art__mark aligned':'agent-art__mark'} alt="" aria-hidden="true"
      loading="lazy" decoding="async" src={import.meta.env.BASE_URL+agent.background}/>}
    <img className="agent-art__portrait" alt={alt} loading={view==='card'?'lazy':'eager'} decoding="async"
      src={import.meta.env.BASE_URL+(full||bust||agent.portrait)}/>
  </div>;
}
