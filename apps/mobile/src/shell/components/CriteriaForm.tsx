import {Text,TextInput,View} from 'react-native'
import {localDate,t,vnd} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import {browse} from '../../data/slices'
import {store} from '../../data/store'
import {styles} from '../shell.styles'
import type {ShellModel} from '../useShell'
import {shellButton} from './shell-button'

/** Typed version of the search needs, used when the guest edits details or two versions differ. */
export function CriteriaForm({model}:{model:ShellModel}){
  const {busy,conflict,errors,form,inputs,notify,online,run,select,set,stale,sync,view}=model
  const button=shellButton(busy)
  const field=(k:'checkIn'|'checkOut'|'guests'|'budgetTotalVnd',label:string,numeric=false)=><View style={{flexGrow:1,flexBasis:148,minWidth:135,gap:6}}>
    <Text style={styles.label}>{t(label)}</Text>
    <TextInput ref={input=>{inputs.current[k]=input}} accessibilityLabel={t(label)} accessibilityHint={errors[k]?t(errors[k]!):undefined} editable={!busy} keyboardType={numeric?'number-pad':'default'}
      placeholder={numeric?'':t('home.date')} style={styles.input} value={form[k]} onChangeText={v=>{
        set({...form,[k]:v});if(view.result)store.dispatch(browse.actions.change({dirty:true}));notify('')
      }}/>
    {errors[k]&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note}>{t(errors[k]!)}</Text>}
  </View>
  return <>
    <View style={styles.row}>{field('checkIn','home.in')}{field('checkOut','home.out')}</View>
    {field('guests','home.guests',true)}{field('budgetTotalVnd','home.money',true)}
    {!!form.budgetTotalVnd&&/^\d+$/.test(form.budgetTotalVnd)&&<Text>{vnd(+form.budgetTotalVnd)}</Text>}
    {stale&&session.context&&<View>
      <Text>{t('home.stale')}</Text>
      <Text>{[session.context.criteria.checkIn,session.context.criteria.checkOut].map(d=>d?localDate(d):'—').join(' → ')} · {session.context.criteria.guests??'—'} {t('home.guests')} · {session.context.criteria.budgetTotalVnd===null?'—':vnd(session.context.criteria.budgetTotalVnd)}</Text>
      {button('home.latest',()=>{const x=session.context!.criteria
        set({locationId:x.locationId,...(x.near?{near:x.near}:{}),filters:{sort:x.sort,mandatory:x.mandatory,preferences:x.preferences,...(x.rooms?{rooms:x.rooms}:{})},checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),budgetTotalVnd:String(x.budgetTotalVnd??'')})
        select([]);conflict(false);notify('')})}
    </View>}
    {button(stale?'home.apply':'home.sync',()=>void run(sync),true,!online)}
  </>
}
