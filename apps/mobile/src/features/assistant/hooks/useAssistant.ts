import {useChatHistory} from './useChatHistory'
import {useChatSources} from './useChatSources'
import {type AssistantProps,useChatState} from './useChatState'
import {useChatTurns} from './useChatTurns'
import {useClarification} from './useClarification'

export type AssistantModel=ReturnType<typeof useAssistant>
export function useAssistant(props:AssistantProps){
 const state=useChatState(props)
 const history=useChatHistory(state)
 const turns=useChatTurns(state)
 const clarification=useClarification(state,history,turns)
 const sources=useChatSources(state,history,clarification)
 return {...state,...history,...turns,...clarification,...sources}
}
