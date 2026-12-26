import {Slot} from 'expo-router'
import {SafeAreaProvider} from 'react-native-safe-area-context'
import {TabBar} from '../src/shell/TabBar'
export default function Layout(){return <SafeAreaProvider><Slot/><TabBar/></SafeAreaProvider>}
