import {Keyboard} from 'react-native'
import {useEffect,useState} from 'react'

export function useKeyboard(){
  const [open,set]=useState(false)
  useEffect(()=>{
    const on=Keyboard.addListener('keyboardDidShow',()=>set(true)),off=Keyboard.addListener('keyboardDidHide',()=>set(false))
    return ()=>{on.remove();off.remove()}
  },[])
  return open
}
