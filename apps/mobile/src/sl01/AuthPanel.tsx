import React, {useRef, useState} from 'react'
import {Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native'
import {useForm} from 'react-hook-form'
import {z} from 'zod'
import {t} from './vi'

const {theme:c,geometry,typography}=require('../../../../packages/design-tokens/Design_Tokens.v1.2.json')
type Values={email:string,password:string,confirm:string}
type Field=keyof Values
type Props={
  register:boolean
  busy:boolean
  message:string
  reason:string
  onBack:()=>void
  switchMode:(email:string)=>void
  submit:(email:string,password:string)=>Promise<void>
}

// Only the next auth screen can consume the email. Never send it in a route.
let handoff=''
export function transferEmail(email:string){handoff=email}
function takeEmail(){const email=handoff;handoff='';return email}

export function AuthPanel({register,busy,message,reason,onBack,switchMode,submit}:Props){
  const [initial]=useState(takeEmail)
  const {watch,setValue,reset}=useForm<Values>({defaultValues:{email:initial,password:'',confirm:''}})
  const values=watch()
  const refs=useRef<Partial<Record<Field,TextInput|null>>>({})
  const [error,setError]=useState<{field:Field,key:string}>()
  const [visible,setVisible]=useState({password:false,confirm:false})
  const [edited,edit]=useState(false)
  const submitting=useRef(false)
  const hide=()=>setVisible({password:false,confirm:false})
  function reject(field:Field,key:string){
    setError({field,key})
    refs.current[field]?.focus()
  }
  async function send(){
    if(submitting.current||busy)return
    const email=values.email.trim()
    if(!z.email().safeParse(email).success)return reject('email','auth.badEmail')
    if(!values.password || (register&&values.password.length<6))return reject('password',register?'auth.minimum':'auth.required')
    if(register&&values.confirm!==values.password)return reject('confirm','auth.mismatch')
    submitting.current=true
    Keyboard.dismiss()
    hide()
    setError(undefined)
    edit(false)
    reset({email,password:'',confirm:''})
    try{await submit(email,values.password)}
    finally{submitting.current=false}
  }
  function field(name:Field,next?:Field){
    const secret=name!=='email'
    const shown=secret&&visible[name]
    const help=error?.field===name?error.key:undefined
    const label=t(name==='confirm'?'auth.confirmField':'auth.'+name)
    return <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box,help&&{borderColor:c.danger}]}>
        <TextInput ref={node=>{refs.current[name]=node}} style={styles.input}
          accessibilityLabel={label} secureTextEntry={secret&&!shown} autoCapitalize="none"
          editable={!busy} autoCorrect={false} autoComplete="off" importantForAutofill="no"
          keyboardType={secret?'default':'email-address'} value={values[name]}
          returnKeyType={next?'next':'done'} onSubmitEditing={()=>next?refs.current[next]?.focus():void send()}
          onChangeText={value=>{setValue(name,value);edit(true);setError(undefined)}}/>
        {secret&&<Pressable disabled={busy} accessibilityRole="button"
          accessibilityLabel={t(shown?'auth.hide':'auth.show')+' '+label.toLowerCase()}
          onPress={()=>setVisible(v=>({...v,[name]:!v[name]}))} style={styles.toggle}>
          <Text style={styles.link}>{t(shown?'auth.hide':'auth.show')}</Text>
        </Pressable>}
      </View>
      {help?<Text accessibilityRole="alert" style={styles.error}>{t(help)}</Text>:
        name==='password'&&register?<Text style={styles.note}>{t('auth.minimum')}</Text>:null}
    </View>
  }
  return <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
    contentContainerStyle={styles.body}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{reset();onBack()}} style={styles.back}>
      <Text style={styles.link}>{t('common.back')}</Text>
    </Pressable>
    <Text accessibilityRole="header" style={styles.title}>{t(register?'auth.new':'auth.login')}</Text>
    <Text style={styles.reason}>{t(reason)}</Text>
    {field('email','password')}
    {field('password',register?'confirm':undefined)}
    {register&&field('confirm')}
    {!!message&&!edited&&!busy&&<Text accessibilityRole="alert" style={styles.error}>{t(message)}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:busy,busy}}
      disabled={busy} onPress={send} style={({pressed})=>[styles.primary,{backgroundColor:busy?c.textSecondary:pressed?c.brandPressed:c.brand}]}>
      <Text style={styles.cta}>{t(busy?'common.wait':register?'auth.new':'auth.login')}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" style={styles.toggle} disabled={busy}
      onPress={()=>{const email=values.email;reset();switchMode(email)}}>
      <Text style={styles.link}>{t(register?'auth.existing':'auth.new')}</Text>
    </Pressable>
    <Text style={[styles.note,{textAlign:'center'}]}>{t('auth.local')}</Text>
  </ScrollView>
}
const touch={minHeight:geometry.minimumTouchHeight,justifyContent:'center' as const}
const styles=StyleSheet.create({
  body:{paddingHorizontal:20,paddingTop:8,paddingBottom:36,gap:18},
  back:{...touch,alignSelf:'flex-start',minWidth:80},
  title:{fontSize:typography.screenTitle.size,lineHeight:typography.screenTitle.lineHeight,fontWeight:'700',color:c.textPrimary},
  reason:{fontSize:16,lineHeight:23,color:c.textSecondary,marginBottom:6},
  group:{gap:7},label:{fontWeight:'600',fontSize:15,color:c.textPrimary},
  box:{flexDirection:'row',borderWidth:1,borderColor:c.controlBorder,borderRadius:12,alignItems:'center'},
  input:{flex:1,minHeight:52,fontSize:16,padding:12,color:c.textPrimary},
  toggle:{...touch,minWidth:60,paddingHorizontal:12,alignItems:'center'},
  primary:{...touch,alignItems:'center',borderRadius:14,padding:16,marginTop:4},
  cta:{fontSize:typography.primaryControl.size,fontWeight:'600',color:c.canvas,textAlign:'center'},
  link:{fontSize:16,color:c.brand,fontWeight:'600'},note:{fontSize:14,lineHeight:20,color:c.textSecondary},
  error:{fontSize:15,lineHeight:21,color:c.danger}
})
