import {type Asked,type ChatDeps,closeTurn,emptyAnswer} from './card-answer.js'
import {type InvalidReason,invalidReasons} from './reading.js'

/** The message is not one TraVi answers. The reason decides the title and the text on the assistant screen. */
export async function answerInvalid(t:Asked,reason:InvalidReason,{phase}:Pick<ChatDeps,'phase'>){
  const out=emptyAnswer(t),[title,summary]=invalidReasons[reason]
  Object.assign(out,{status:'REFUSED',summary,invalid:{reason,title}})
  if(await phase('VALIDATING'))await phase('DONE',tx=>closeTurn(tx,t.id,out,'chat-v2'))
  return true
}
