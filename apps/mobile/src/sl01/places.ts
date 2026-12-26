import {draft} from './session'
// Names come from the server catalog. Đà Lạt is known before the first response.
const names=new Map([[draft.locationId,'Đà Lạt']])
export function rememberPlaces(items:{id:string,label?:string}[]){
  for(const {id,label} of items)if(label)names.set(id,label)
}
export const placeName=(id:string=draft.locationId)=>names.get(id)
/** Match names typed without Vietnamese accents. */
export const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim()
