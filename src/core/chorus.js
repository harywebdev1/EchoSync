// Prefer the first occurrence of the longest repeated phrase, ignoring
// isolated repeated lines and adjacent echoes within the same section.
export function chorusStart(data) {
  if (data?.type !== 'synced' || !Array.isArray(data.lines)) return null
  const rows = data.lines.map(line=>({
    time:line.time,
    key:String(line.sourceText || line.text || '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,'')
  })).filter(row=>Number.isFinite(row.time) && row.key.length>=4).slice(0,500)
  let best=null, score=0
  for(let i=0;i<rows.length;i++){
    const first=rows[i]
    if(first.time<8) continue
    for(let j=i+2;j<rows.length;j++){
      if(rows[j].key!==first.key || rows[j].time-first.time<25) continue
      let count=0
      const distinct=new Set()
      while(i+count<j && j+count<rows.length && rows[i+count].key===rows[j+count].key &&
        rows[i+count].time-first.time<28 && rows[j+count].time-rows[j].time<28){
        distinct.add(rows[i+count].key)
        count++
      }
      if(distinct.size>=2 && count>score){score=count;best=first.time}
    }
  }
  return best
}
