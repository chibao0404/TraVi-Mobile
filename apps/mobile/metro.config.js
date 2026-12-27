const {getDefaultConfig}=require('expo/metro-config')
const config=getDefaultConfig(__dirname)
// A module is run when it is first used, not when the app starts.
config.transformer.getTransformOptions=async()=>({transform:{experimentalImportSupport:false,inlineRequires:true}})
module.exports=config
