import {createContext,useContext,useEffect} from 'react'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

/** The shell passes a setter here. A page whose photo reaches behind the status bar tells the shell while it is open. */
export const CoverHost=createContext<(shown:boolean)=>void>(()=>{})
/** Space the photo has to fill above the page's own margin. */
export function useCover(){
  const show=useContext(CoverHost)
  useEffect(()=>{show(true);return ()=>show(false)},[show])
  return useSafeAreaInsets().top
}
