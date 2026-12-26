export type Point={latitude:number,longitude:number}
let known:Point|undefined,asked=false
/** The phone's position. It stays on the device and is only used to show a distance.
 * The system prompt opens once per session by itself, and again only when the guest asks. */
export async function currentPosition(again=false):Promise<Point|null>{
  if(known)return known
  try{
    // Loaded late, so a build without the native module still opens.
    const gps=require('expo-location') as typeof import('expo-location')
    const ask=again||!asked
    asked=true
    const permission=ask?await gps.requestForegroundPermissionsAsync():await gps.getForegroundPermissionsAsync()
    if(!permission.granted)return null
    const fix=await gps.getLastKnownPositionAsync()??await gps.getCurrentPositionAsync({accuracy:gps.Accuracy.Balanced})
    known={latitude:fix.coords.latitude,longitude:fix.coords.longitude}
    return known
  }catch{return null}
}
/** The same rough road distance the server uses for the city centre: a straight line plus 40%. */
export function roadKm(a:Point,b:Point){
  const rad=Math.PI/180,x=Math.sin((b.latitude-a.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2
  return Math.round(2*6371*Math.asin(Math.sqrt(x))*1.4*10)/10
}
