import {Slot} from 'expo-router'
import {StatusBar} from 'react-native'
import {SafeAreaProvider} from 'react-native-safe-area-context'
import {TabBar} from '../src/shell/TabBar'
// Dark clock and icons by default. The search tab turns them white over its photo.
export default function Layout(){return <SafeAreaProvider><StatusBar barStyle="dark-content"/><Slot/><TabBar/></SafeAreaProvider>}
