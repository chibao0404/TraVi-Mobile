import {Text} from 'react-native'
import {t} from '../../core/i18n/vi'
import {browse} from '../../data/slices'
import {store} from '../../data/store'
import {Explore} from '../../features/search/Explore'
import {Action} from '../../shared/ui/Action'
import {Rise} from '../../shared/ui/Rise'
import {CriteriaForm} from '../components/CriteriaForm'
import {shellButton} from '../components/shell-button'
import {StatusNote} from '../components/StatusNote'
import type {ShellModel} from '../useShell'

export function SearchTab({model}:{model:ShellModel}){
  const {boot,busy,detailReady,dialog,gate,go,inner,inputs,leaveNotice,list,message,online,origin,requireSearch,restoreScroll,
    route,run,savedTop,scopeVersion,scroll,separate,showErrors,stale,syncStatus,validate,view}=model
  const button=shellButton(busy)
  return <Rise on={view.page} gap={14}>
    {syncStatus==='unsynced'&&<Text accessibilityRole="alert">{t('home.unsynced')}</Text>}
    <Explore key={scopeVersion} top={savedTop} separate={separate} leaveSale={()=>leaveNotice('sale')} chat={()=>go('chat')} stay={()=>route(origin?.id)} feedback={<>
      {dialog!=='gate'&&<StatusNote model={model}/>}
      {inner&&stale&&<Action outline title="Đối chiếu nhu cầu" onPress={()=>store.dispatch(browse.actions.change({page:'start',ready:false}))}/>}
      {!online&&!busy&&button('common.retry',()=>void run(boot))}
    </>} restored={()=>{detailReady.current=true;restoreScroll(0,Infinity)}}
      invalid={field=>{validate(true);requireSearch(true);requestAnimationFrame(()=>inputs.current[field]?.focus())}}
      recover={error=>void run(async()=>{throw error})}
      busy={busy} gate={gate} list={list} scroll={scroll} showForm={stale||showErrors||syncStatus==='invalid'||syncStatus==='unsynced'}>
      <CriteriaForm model={model}/>
    </Explore>
  </Rise>
}
