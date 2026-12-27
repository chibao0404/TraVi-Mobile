export type Point={latitude:number|null,longitude:number|null}
/** Rough road distance: a straight line plus 40%. Null when either place has no coordinates. */
export function distance(a:Point|null,b:Point){
  if(!a||a.latitude===null||a.longitude===null||b.latitude===null||b.longitude===null)return null
  const rad=Math.PI/180,x=Math.sin((b.latitude-a.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2
  return Math.round(2*6371*Math.asin(Math.sqrt(x))*1.4*10)/10
}
type City={centerName:string|null,centerLatitude:number|null,centerLongitude:number|null}
/** The measured road distance when there is one, otherwise the estimate. */
export const toCenter=(city:City,hotel:Point&{centerRoadKm:number|null})=>hotel.centerRoadKm??distance(center(city),hotel)
export const center=(city:City):Point&{name:string|null}=>({name:city.centerName,latitude:city.centerLatitude,longitude:city.centerLongitude})
