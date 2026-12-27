const {withDangerousMod}=require('expo/config-plugins')
const {mkdirSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
/** The project's server runs on the developer's computer and the phone reaches it over USB (adb reverse). A release
 * build may use plain HTTP for those loopback addresses only; every other address still needs HTTPS. */
module.exports=config=>withDangerousMod(config,['android',async mod=>{
  const source=join(mod.modRequest.platformProjectRoot,'app/src/release')
  mkdirSync(join(source,'res/xml'),{recursive:true})
  writeFileSync(join(source,'res/xml/local_server.xml'),`<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain>127.0.0.1</domain>
    <domain>localhost</domain>
    <domain>10.0.2.2</domain>
    <domain>0.0.0.0</domain>
  </domain-config>
</network-security-config>
`)
  writeFileSync(join(source,'AndroidManifest.xml'),`<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/local_server"/>
</manifest>
`)
  return mod
}])
