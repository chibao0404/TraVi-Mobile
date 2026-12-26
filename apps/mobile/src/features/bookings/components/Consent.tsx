import {Pressable,Text,View} from 'react-native'
import {useEffect,useState} from 'react'
import type {Quote} from '../../../domain/booking'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {Summary} from './BookingSummary'

export function Consent({quote:q,offset,send,blocked,back,retry}:{retry?:number,quote:Quote,offset:number,send:()=>void,blocked:boolean,back:()=>void}){
  const [accepted,accept]=useState(false)
  const [now,tick]=useState(Date.now)
  useEffect(()=>{const t=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(t)},[])
  const left=Math.max(0,Math.ceil((Date.parse(q.expiresAt)-now-offset)/1000))
  return <>
    <Summary row={q} retry={retry}/>
    <View style={{backgroundColor:c.brandTint,padding:14,borderRadius:16,gap:6}}>
      <Text style={left>60?s.label:s.bad}>{left?'Báo giá còn '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Báo giá đã hết hạn'}</Text>
      <Text style={s.note}>Báo giá chưa giữ phòng. Chưa thu tiền ở bước này.</Text>
    </View>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted,disabled:blocked||!left}} disabled={blocked||!left}
      onPress={()=>accept(!accepted)} style={[s.row,{minHeight:48,flexWrap:'nowrap'}]}>
      <View style={{borderWidth:2,borderColor:c.brand,borderRadius:6,width:26,height:26,alignItems:'center',justifyContent:'center',backgroundColor:accepted?c.brand:c.canvas}}>
        <Text allowFontScaling={false} style={{color:c.canvas,fontWeight:'bold'}}>✓</Text>
      </View>
      <Text style={[s.label,{flex:1}]}>Tôi đồng ý với giá và chính sách hủy trên.</Text>
    </Pressable>
    <Action solid disabled={!accepted||blocked||!left} title="Xác nhận đặt phòng" onPress={send}/>
    {!left&&<Action outline title="Lấy báo giá mới" disabled={blocked} onPress={back}/>}
  </>
}
