import {Image,Text,View} from 'react-native'
import {startTransition,useEffect,useState} from 'react'
import {t} from '../../core/i18n/vi'
import {placeCover,placeName} from '../../core/places'
import {imageSource} from '../../core/server'
import {SearchFacts} from '../../shared/search-form/SearchFacts'
import {SheetHost} from '../../shared/search-form/Sheet'
import {Action} from '../../shared/ui/Action'
import {useCover} from '../../shared/ui/Cover'
import {AppHeader} from '../../shared/ui/Headers'
import {labels} from '../../shared/ui/labels'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {cameBack} from '../../shared/ui/turn'
import {FlashSale} from '../flash-sale/FlashSale'
import {HomeLists} from '../home/HomeLists'
import {FiltersButton,Notice,StayScopeBar} from './components/SearchParts'
import type {ExploreModel} from './useExplore'

// Lets the tab bar finish its slide first.
const listDelay=220
export function StartPage({model}:{model:ExploreModel}){
  const {busy,children,feedback,filter,find,form,go,host,inset,onSuggestion,open,openSale,owner,
    pending,showForm,stale,syncStatus,update}=model
  const cover=placeCover(form.locationId),top=useCover()
  // Coming back needs the full page at once, to return to the same place.
  // The search box shows at once. The long lists follow in the background, where a tap can interrupt them.
  const [lists,showLists]=useState(cameBack)
  useEffect(()=>{const timer=setTimeout(()=>startTransition(()=>showLists(true)),listDelay);return ()=>clearTimeout(timer)},[])
  return <>
    <View style={{gap:8}}>
      <View style={{marginHorizontal:-inset,marginTop:-inset-top,backgroundColor:c.textPrimary}}>
        {cover&&<Image source={imageSource(cover)} style={{position:'absolute',width:'100%',height:'100%',opacity:.42}} accessibilityLabel={form.label??placeName(form.locationId)??'Điểm đến'}/>}
        <View style={{paddingHorizontal:inset,paddingTop:inset+top,paddingBottom:38,gap:4}}>
          <AppHeader hero/>
          <Text accessibilityRole="header" style={[s.title,{color:'white'}]}>{t('home.title')}</Text>
        </View>
      </View>
      <View style={[s.panel,{marginTop:-32,padding:9,gap:8,shadowColor:'#000',shadowOpacity:.09,shadowRadius:10,elevation:3}]}>
        <SearchFacts value={{...form,guests:+form.guests||null,rooms:filter.rooms,budgetTotalVnd:+form.budgetTotalVnd||null}} open={open}/>
        <View style={{flexDirection:'row',gap:8}}>
          <FiltersButton model={model}/>
          <View style={{flex:1}}><Action title="Tìm phòng" solid icon="magnify" disabled={busy||syncStatus==='stale'} onPress={()=>void find(form)}/></View>
        </View>
      </View>
      <StayScopeBar model={model}/>
    </View>
    <Notice model={model}/>{feedback}
    {!!(filter.mandatory.length+filter.preferences.length)&&<Text style={s.note}>{labels(filter.mandatory)} · {labels(filter.preferences.map(p=>p.attribute))}</Text>}
    {showForm&&children}
    {lists&&<><FlashSale busy={busy} inset={inset} open={onSuggestion} all={openSale}/>
    <HomeLists busy={busy} inset={inset} open={onSuggestion}/></>}
    <SheetHost control={host} pending={pending} owner={owner}/>
  </>
}
