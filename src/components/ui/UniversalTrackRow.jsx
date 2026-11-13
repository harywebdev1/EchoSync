import { Heart, Play, Plus } from 'lucide-react'
import { Cover } from '../Cover.jsx'
import { ArtistLinks } from '../ArtistLinks.jsx'
import { UniversalButton } from './UniversalButton.jsx'
export function UniversalTrackRow({track,tracks,onPlay,onLike,onQueue,onOpenArtist,liked=false,className='',actions,detail,onPrefetch,...props}) {
  const play=()=>onPlay?.(track,tracks)
  return <div {...props} data-track-id={track.id} className={'universal-track-row '+className} onClick={play} onMouseEnter={()=>onPrefetch?.(track)}><UniversalButton variant="icon" aria-label={'Play '+track.title} onClick={event=>{event.stopPropagation();play()}}><Cover track={track}/><Play className="row-play-glyph"/></UniversalButton><div className="utr-copy"><button className="text-btn" onClick={event=>{event.stopPropagation();play()}}><strong>{track.title}</strong></button><ArtistLinks track={track} onOpenArtist={onOpenArtist}/></div><div className="utr-actions quick-actions" onClick={event=>event.stopPropagation()}>{detail}{onLike&&<UniversalButton variant="icon" aria-label={(liked?'Unlike ':'Like ')+track.title} onClick={()=>onLike(track)}><Heart fill={liked?'currentColor':'none'}/></UniversalButton>}{onQueue&&<UniversalButton variant="icon" aria-label={'Queue '+track.title} onClick={()=>onQueue(track)}><Plus/></UniversalButton>}{actions}</div></div>
}
