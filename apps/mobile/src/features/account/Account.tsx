import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Pressable,StyleSheet,Text,View} from 'react-native'
import {t} from '../../core/i18n/vi'
import {Action} from '../../shared/ui/Action'
import {ConfirmDialog} from '../../shared/ui/ConfirmDialog'
import {s} from '../../shared/ui/styles'
import {c,g} from '../../shared/ui/tokens'
import {PartnerEntry} from '../requests/PartnerEntry'

type Props={
  offlineOwner?:boolean,registered:boolean,email?:string|null,busy:boolean,permission:string,confirming:boolean,
  profile:()=>void,stays:(booked:boolean)=>void,settings:()=>void,login:()=>void,requestLogout:()=>void,cancel:()=>void,logout:()=>void
}

function MenuRow({icon,title,detail,busy,onPress}:{
  icon:MaterialDesignIconsIconName,title:string,detail:string,busy:boolean,onPress?:()=>void
}){
  const content=<>
    <View style={styles.icon}><Icon name={icon} size={18} color={c.textSecondary}/></View>
    <View style={styles.info}>
      <Text style={s.label}>{t(title)}</Text>
      <Text style={s.note}>{t(detail)}</Text>
    </View>
    {onPress&&<Icon name="chevron-right" color={c.textSecondary} size={20}/>}
  </>
  if(!onPress)return <View style={styles.row}>{content}</View>
  return <Pressable accessibilityRole="button" accessibilityLabel={t(title)} accessibilityHint={t(detail)}
    disabled={busy} accessibilityState={{disabled:busy}} onPress={onPress}
    style={({pressed})=>[styles.row,pressed&&styles.pressed,busy&&styles.disabled]}>{content}</Pressable>
}

export function Account(p:Props){
  if(!p.registered)return <View style={[styles.group,{padding:12,gap:9}]}>
    <View style={{flexDirection:'row',alignItems:'center',gap:9}}>
      <View style={styles.avatar}><Icon name="account-outline" size={20} color={c.brand}/></View>
      <View style={styles.info}>
        <Text style={s.name}>{t(p.offlineOwner?'common.offline':'account.guest')}</Text>
        {!p.offlineOwner&&<Text style={s.note}>{t('account.signInHint')}</Text>}
      </View>
    </View>
    {p.offlineOwner&&<Action outline title={t('account.savedTab')} onPress={()=>p.stays(false)} disabled={p.busy}/>}
    <Action solid title={t('auth.login')} onPress={p.login} disabled={p.busy}/>
  </View>
  const initial=Array.from(p.email?.trim()??'')[0]?.toLocaleUpperCase('vi-VN')
  return <>
    <View style={[styles.group,styles.profile]}>
      <View style={styles.avatar} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {initial?<Text style={[s.name,{color:c.brand}]}>{initial}</Text>:<Icon name="account-outline" size={20} color={c.brand}/>}
      </View>
      <View style={styles.info}>
        {!!p.email&&<Text selectable style={s.name}>{p.email}</Text>}
        <Text style={[s.note,{color:c.success}]}>{t('account.active')}</Text>
      </View>
    </View>
    <View style={[styles.section,styles.group,{padding:10}]}>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <Icon name="bed-outline" color={c.brand} size={19}/>
        <Text accessibilityRole="header" style={s.name}>{t('nav.stays')}</Text>
      </View>
      <View style={{flexDirection:'row',gap:8}}>
        {(['bookmark-outline','calendar-check-outline'] as const).map((icon,i)=>
          <Pressable key={icon} accessibilityRole="button" disabled={p.busy} accessibilityState={{disabled:p.busy}}
            onPress={()=>p.stays(i===1)} style={({pressed})=>[s.action,styles.group,{flex:1},pressed&&styles.pressed]}>
            <Icon name={icon} size={18} color={c.brand}/>
            <Text style={[s.label,{flexShrink:1}]}>{t(i?'account.bookedTab':'account.savedTab')}</Text>
          </Pressable>)}
      </View>
    </View>
    <View style={styles.group}><MenuRow icon="account-edit-outline" title="account.profile" detail="account.profileHint" busy={p.busy} onPress={p.profile}/></View>
    <PartnerEntry busy={p.busy}/>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{t('nav.notifications')}</Text>
      <View style={styles.group}>
        <MenuRow icon="bell-outline" title="account.permission" detail={p.permission} busy={p.busy}/>
        <View style={styles.divider}/>
        <MenuRow icon="tune-variant" title="auth.settings" detail="account.openSettings" busy={p.busy} onPress={p.settings}/>
      </View>
    </View>
    <View style={[styles.section,styles.help]}>
      <Text style={s.label}>{t('account.help')}</Text>
      <Text style={s.note}>{t('auth.help')}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:p.busy}} disabled={p.busy} onPress={p.requestLogout}
      style={({pressed})=>[s.action,styles.logout,pressed&&{backgroundColor:c.dangerTint},p.busy&&styles.disabled]}>
      <Icon name="logout" color={c.danger} size={18}/>
      <Text style={[s.label,{color:c.danger,flexShrink:1}]}>{t('auth.logout')}</Text>
    </Pressable>
    {p.confirming&&<ConfirmDialog title={t('auth.confirm')} busy={p.busy} action={t('auth.logout')}
      keep={t('auth.stay')} cancel={p.cancel} confirm={p.logout}>
      <Text style={s.note}>{t('account.logoutHint')}</Text>
    </ConfirmDialog>}
  </>
}

const styles=StyleSheet.create({
  group:{borderWidth:1,borderColor:c.divider,borderRadius:16,overflow:'hidden'},
  profile:{flexDirection:'row',alignItems:'center',padding:12,gap:9},
  avatar:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:32,backgroundColor:c.brandTint},
  info:{flex:1,gap:4},
  section:{gap:8},
  heading:{...s.label,color:c.textSecondary,fontSize:13},
  row:{flexDirection:'row',alignItems:'center',minHeight:g.minimumTouchHeight,padding:9,gap:9},
  icon:{width:28,height:28,borderRadius:10,backgroundColor:c.surfaceSubtle,alignItems:'center',justifyContent:'center'},
  divider:{height:1,backgroundColor:c.divider},
  help:{padding:10,borderRadius:14,backgroundColor:c.surfaceSubtle},
  logout:{borderWidth:1,borderColor:c.danger},
  pressed:{backgroundColor:c.surfaceSubtle},
  disabled:{opacity:0.44}
})
