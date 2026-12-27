// Pages replace each other, so nothing else tells a new page that the guest came back to it.
const hold=400
let at=0
/** Call it when a back button or gesture leaves a page. */
export const turnBack=()=>{at=Date.now()}
/** True for the page that appears right after a back press. */
export const cameBack=()=>Date.now()-at<hold
