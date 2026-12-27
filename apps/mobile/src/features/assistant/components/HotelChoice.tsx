import {useState} from 'react'
import {Image,StyleSheet,Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {imageSource} from '../../../core/server'
import {Action} from '../../../shared/ui/Action'
import {catalogImage} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {SaleTag} from '../../flash-sale/SaleTag'
import {comboText,type StayCard} from '../stay-card'

export type Alternative={card:StayCard,priceDiffVnd:number,distanceKm:number|null}
const gap=(n:number)=>n===0?'Cùng mức giá':n<0?'Rẻ hơn '+vnd(-n):'Cao hơn '+vnd(n)
/** Up to three hotels close to the current one. The guest picks which one replaces it. */
export function HotelChoice({items,current,opened,pick}:{items:Alternative[],current:string,opened:boolean,pick?:(hotelName:string)=>void}){
  const [open,show]=useState(opened)
  return <View style={{gap:8}}>
    <Action outline icon="bed-outline" title="Đổi khách sạn" expanded={open} disabled={!pick} onPress={()=>show(!open)}/>
    {open&&<View style={styles.box}>
      <Text accessibilityRole="header" style={s.label}>{items.length?'Khách sạn tương tự '+current:'Không còn khách sạn nào khác hợp nhu cầu này.'}</Text>
      {items.map(({card,priceDiffVnd,distanceKm})=>{
        const {room,hotelName,price}=card,photo=catalogImage(room)
        return <View key={room.id} style={styles.item}>
          <View style={{flexDirection:'row',gap:8}}>
            {photo&&<Image resizeMethod="resize" accessibilityLabel={photo.alt} source={imageSource(photo.id,photo.version)} style={styles.photo}/>}
            <View style={{flex:1,gap:2}}>
              <Text style={s.label}>{hotelName}</Text>
              <Text style={s.note}>{comboText(card.combo)||room.name}</Text>
              <SaleTag sale={price.flashSale} nights={price.nights.length}/>
              <Text style={[s.label,{fontWeight:'700'}]}>{vnd(price.totalVnd)}</Text>
              <Text style={[styles.small,priceDiffVnd<0&&{color:c.success}]}>{[gap(priceDiffVnd),distanceKm===null?'':'cách khách sạn cũ khoảng '+distanceKm.toLocaleString('vi-VN')+' km'].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <Action outline title="Chọn khách sạn này" label={'Chọn '+hotelName} disabled={!pick} onPress={()=>pick?.(hotelName)}/>
        </View>
      })}
    </View>}
  </View>
}
const styles=StyleSheet.create({
  box:{borderWidth:1,borderColor:c.divider,borderRadius:18,padding:10,gap:9,backgroundColor:c.canvas},
  item:{gap:8,borderTopWidth:1,borderColor:c.divider,paddingTop:9},
  photo:{width:62,height:62,borderRadius:12},
  small:{fontSize:13,lineHeight:18,color:c.textSecondary}
})
