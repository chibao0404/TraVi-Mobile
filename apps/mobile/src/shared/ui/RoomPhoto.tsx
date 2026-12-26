import {Image,Text,View} from 'react-native'
import {imageSource} from '../../core/server'
import type {Room} from '../../domain/catalog'
import {s} from './styles'

type Pictured=Pick<Room,'id'|'images'>
export function catalogImage(room:Pictured){
  return room.images.find(i=>i.roomId===room.id)
}
export function Photo({room}:{room:Pictured}){
  const image=catalogImage(room)
  return image?<View style={s.photo}><Image accessibilityLabel={image.alt} source={imageSource(image.id,image.version)} style={s.fill}/></View>:<Text>Chưa có ảnh</Text>
}
