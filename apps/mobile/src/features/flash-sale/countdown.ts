const two=(n:number)=>String(n).padStart(2,'0')
export function countdown(ms:number){
  const n=Math.max(0,Math.ceil(ms/1000))
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(two).join(':')
}
