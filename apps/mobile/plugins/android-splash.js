const {withDangerousMod}=require('expo/config-plugins')
const {cpSync}=require('node:fs')
const {join}=require('node:path')
/** The android folder is generated. This puts the start screen with the TraVi mark back after every prebuild. */
module.exports=config=>withDangerousMod(config,['android',async mod=>{
  const {projectRoot,platformProjectRoot}=mod.modRequest
  cpSync(join(projectRoot,'assets/android-splash'),join(platformProjectRoot,'app/src/main/res'),{recursive:true})
  return mod
}])
