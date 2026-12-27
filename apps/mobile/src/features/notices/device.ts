import type * as Api from 'expo-notifications'
import {Linking,Platform} from 'react-native'
import {session} from '../../core/session/native'
import type {NoticeFeed} from '../../domain/notice'

// The server writes every notice from stored forecasts. This file only hands them to Android or iOS.
const channel='travi-notices',shownKey='shownNotices',remember=20
// Loaded on first use, so it costs nothing at startup.
const load=async()=>require('expo-notifications') as typeof Api
export type Permission='granted'|'ask'|'settings'
export async function permission():Promise<Permission>{
  const {granted,canAskAgain,status}=await (await load()).getPermissionsAsync()
  return granted?'granted':canAskAgain||status==='undetermined'?'ask':'settings'
}
/** Only runs when the guest presses the button. */
export async function allow():Promise<Permission>{
  if(await permission()==='settings'){await Linking.openSettings();return 'settings'}
  const api=await load()
  await prepare(api)
  await api.requestPermissionsAsync()
  return permission()
}
async function prepare(api:typeof Api){
  // Android never lets a notice without sound or vibration pop up over the screen: it goes straight to the tray.
  api.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false,
    // Some phones look at this and not at the channel when they decide what pops up.
    priority:api.AndroidNotificationPriority.HIGH})})
  if(Platform.OS==='android')await api.setNotificationChannelAsync(channel,{name:'Thời tiết và chuyến đi',importance:api.AndroidImportance.HIGH})
}
let queue=Promise.resolve()
/** Schedules the coming daily notices, so they appear while the app is closed, and shows each new weather warning once. */
export function deliver(feed:NoticeFeed,current:()=>boolean){
  const next=queue.then(async()=>{
    if(!current()||await permission()!=='granted')return
    const api=await load()
    await prepare(api)
    const wanted=new Set(feed.upcoming.map(x=>x.id))
    for(const {identifier,trigger} of await api.getAllScheduledNotificationsAsync()){
      // Some phones hold a due notice back until the app opens. It is about to show, so it must not be removed here.
      const at=(trigger as {value?:number}|null)?.value,due=typeof at==='number'&&at<=Date.now()
      if(identifier.startsWith('weather:')&&!wanted.has(identifier)&&!due)await api.cancelScheduledNotificationAsync(identifier)
    }
    for(const {id,title,body,at} of feed.upcoming)if(Date.parse(at)>Date.now())
      await api.scheduleNotificationAsync({identifier:id,content:{title,body,priority:api.AndroidNotificationPriority.HIGH,data:{bookingId:null}},trigger:{type:api.SchedulableTriggerInputTypes.DATE,date:new Date(at),channelId:channel}})
    const shown:string[]=JSON.parse(await session.port.load(shownKey)??'[]')
    const fresh=feed.items.filter(x=>x.unread&&(x.kind==='WEATHER_ALERT'||x.kind==='SEVERE_WEATHER')&&!shown.includes(x.id))
    if(!fresh.length)return
    await session.port.save(shownKey,JSON.stringify([...shown,...fresh.map(x=>x.id)].slice(-remember)))
    for(const {id,title,body,bookingId} of fresh)
      await api.scheduleNotificationAsync({identifier:id,content:{title,body,priority:api.AndroidNotificationPriority.HIGH,data:{bookingId}},trigger:Platform.OS==='android'?{channelId:channel}:null})
  }).catch(()=>{})
  queue=next
  return next
}
/** Calls back when the guest taps a notice of this app, also when the tap started the app. */
export function onTap(open:(bookingId:string|null)=>void){
  let live=true,remove=()=>{}
  void load().then(api=>{
    if(!live)return
    const read=(response:Api.NotificationResponse|null)=>{
      const id=response?.notification.request.identifier
      if(!live||!id?.startsWith('weather:'))return
      api.clearLastNotificationResponse()
      const booking=response!.notification.request.content.data?.bookingId
      open(typeof booking==='string'?booking:null)
    }
    read(api.getLastNotificationResponse())
    const listener=api.addNotificationResponseReceivedListener(read)
    remove=()=>listener.remove()
  }).catch(()=>{})
  return ()=>{live=false;remove()}
}
