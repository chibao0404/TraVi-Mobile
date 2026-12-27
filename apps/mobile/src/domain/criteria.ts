const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
export const draft={locationId:'139b691a-1e30-5734-83cf-32e30503cf14',checkIn:null as string|null,
  checkOut:null as string|null,guests:2 as number|null,budgetTotalVnd:null as number|null,mandatory:[] as string[],preferences:[] as {attribute:string,value:boolean,source:'FORM'|'IMAGE_CONFIRMED',analysisId:string|null}[],sort:'RELEVANCE'}
/** rooms is the exact number of rooms in one hotel. Without it, TraVi decides. */
/** A point to stay close to. locationId is still its city. */
export type Near={latitude:number,longitude:number,label:string}
export type Criteria=typeof draft&{rooms?:number,near?:Near}
type Form={near?:Near,locationId?:string,filters?:Pick<Criteria,'mandatory'|'preferences'|'sort'|'rooms'>,checkIn:string,checkOut:string,guests:string,budgetTotalVnd:string}
export function validateDraft(form:Form,now=Date.now()){
  const {checkIn:a,checkOut:b,guests,budgetTotalVnd:money}=form
  const errors:Partial<Record<keyof Form,string>>={}
  const today=day.format(now)
  for(const key of ['checkIn','checkOut'] as const){
    const value=form[key]
    if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||
      !new Date(value).toISOString().startsWith(value)))errors[key]='home.badDate'
  }
  if(a&&!errors.checkIn&&a<today)errors.checkIn='home.past'
  if(a&&b&&!errors.checkIn&&!errors.checkOut){
    if(b<=a)errors.checkOut='home.order'
    else if(Date.parse(b)-Date.parse(a)>366*86400000)errors.checkOut='home.duration'
  }
  if(guests&&!/^([1-9]|1\d|20)$/.test(guests))errors.guests='home.guestRange'
  if(!/^\d*$/.test(money)||!Number.isSafeInteger(+money))errors.budgetTotalVnd='home.budgetRange'
  const criteria:Criteria|null=Object.keys(errors).length?null:{
    ...draft,...form.filters,locationId:form.locationId??draft.locationId,checkIn:a||null,checkOut:b||null,guests:guests?+guests:null,budgetTotalVnd:money?+money:null,...(form.near?{near:form.near}:{})
  }
  return {errors,criteria}
}

export function formOf(x:Criteria){
  return {locationId:x.locationId,...(x.near?{near:x.near}:{}),checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),
    budgetTotalVnd:String(x.budgetTotalVnd??''),filters:{mandatory:x.mandatory,preferences:x.preferences,sort:x.sort,...(x.rooms?{rooms:x.rooms}:{})}}
}
