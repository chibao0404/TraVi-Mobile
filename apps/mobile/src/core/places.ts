import {draft} from '../domain/criteria'

type Place={id:string,label?:string,coverImageId?:string|null}
// Names and covers come from the server catalog only.
const known=new Map<string,Place>()
export function rememberPlaces(items:Place[]){
  for(const place of items)if(place.label)known.set(place.id,place)
}
export const placeName=(id:string=draft.locationId)=>known.get(id)?.label
export const placeCover=(id:string=draft.locationId)=>known.get(id)?.coverImageId
/** Match names typed without Vietnamese accents. */
export const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim()
