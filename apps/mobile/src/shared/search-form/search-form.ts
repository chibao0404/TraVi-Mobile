import {initial} from '../../data/slices'

export type Editor='dates'|'location'|'people'|'filter'
export type Form=typeof initial
export type Offer={from:string,to:string,room:string,name:string}
export const inside=(form:Form,offer:Offer)=>form.checkIn>=offer.from&&form.checkOut<=offer.to
export type Request={kind:Editor,offer?:Offer}
export type SheetControl={show:(request?:Request)=>void}
