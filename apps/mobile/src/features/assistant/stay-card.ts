import type {Combo,Result} from '../../domain/catalog'

/** One bookable suggestion in the chat: a single room, or several rooms of one hotel sold as one order. */
export type StayCard=Pick<Result['items'][number],'room'|'hotelName'|'price'>&{combo?:Combo}
export const comboText=(combo?:Combo)=>combo?combo.rooms.map(r=>r.quantity+' × '+r.room.name).join(' + '):''
