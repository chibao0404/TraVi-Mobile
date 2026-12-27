import {Text,View} from 'react-native'
import {t} from '../../core/i18n/vi'
import {StackHeader} from '../../shared/ui/Headers'
import {styles} from '../shell.styles'
import type {ShellModel} from '../useShell'

export function StatusNote({model}:{model:ShellModel}){
  const {busy,flow,leave,message}=model
  return busy&&flow?<View style={{gap:10}}><StackHeader title={flow==='result'?'Kết quả yêu cầu':flow==='quote'?'Kiểm tra và đặt phòng':'Chi tiết đặt phòng'} back={leave} busy/><Text accessibilityLiveRegion="polite" style={styles.note}>Đang kiểm tra dữ liệu từ máy chủ…</Text></View>:busy||message?<Text accessibilityLiveRegion="polite" style={styles.note}>{t(busy?'common.wait':message)}</Text>:null
}
