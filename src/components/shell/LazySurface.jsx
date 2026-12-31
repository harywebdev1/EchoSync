import { Component, Suspense, lazy, useEffect, useMemo, useState } from 'react'

export function SurfaceSkeleton({ kind = 'view', onRetry }) {
  const [slow,setSlow]=useState(false)
  useEffect(()=>{const timer=setTimeout(()=>setSlow(true),8000);return()=>clearTimeout(timer)},[])
  return <div className={`surface-skeleton skeleton-${kind}`} role="status" aria-label="Opening panel" aria-busy="true">
    <div className="skeleton-shapes" aria-hidden="true"><i/><i/><div>{Array.from({length:6},(_,i)=><span key={i}/>)}</div></div>
    {slow&&<div className="surface-retry">This panel is taking longer than usual. <button className="text-btn" onClick={onRetry}>Retry panel</button></div>}
  </div>
}
class ChunkBoundary extends Component {
  state={failed:false}
  static getDerivedStateFromError(){return{failed:true}}
  render(){return this.state.failed?<div className="surface-retry" role="alert">This panel could not open. <button className="primary-btn" onClick={this.props.onRetry}>Retry panel</button></div>:this.props.children}
}
export function makeLazySurface(load, name, kind='modal', retryLoad=load) {
  let pending
  // Failed module URLs can stay rejected for the document lifetime. Share a
  // single recovery request between preloads and every mounted consumer.
  function loadModule(manual = false) {
    if (pending && !manual) return pending
    const request = (manual ? retryLoad : load)().catch(async error => {
      if (manual || retryLoad === load) throw error
      await new Promise(resolve => setTimeout(resolve, 300))
      return retryLoad()
    })
    pending = request
    request.catch(() => { if (pending === request) pending = null })
    return request
  }
  function Surface(props){
    const [attempt,setAttempt]=useState(0)
    const View=useMemo(()=>lazy(()=>loadModule(attempt > 0).then(module=>({default:module[name]}))),[attempt])
    const retry=()=>setAttempt(n=>n+1)
    return <ChunkBoundary key={attempt} onRetry={retry}><Suspense fallback={<SurfaceSkeleton kind={kind} onRetry={retry}/>}><View {...props}/></Suspense></ChunkBoundary>
  }
  Surface.preload=()=>loadModule().catch(()=>undefined)
  return Surface
}
