export const actionSchema={"type":"object","properties":{"action":{"type":"string","enum":["SEARCH_CURRENT","PROPOSE_CHANGE","COMPARE","CLARIFY","REFUSE"]},"guests":{"type":"integer"},"amountVnd":{"type":"integer"},"unit":{"type":"string","enum":["NONE","NIGHT","TOTAL"]},"preference":{"type":"string","enum":["NONE","DESK","WIFI"]},"rooms":{"type":"array","items":{"type":"string","enum":["r1","r2","r3"]}},"guestText":{"type":"string"},"amountText":{"type":"string"},"unitText":{"type":"string"},"preferenceText":{"type":"string"},"refText":{"type":"string"}},"required":["action","guests","amountVnd","unit","preference","rooms","guestText","amountText","unitText","preferenceText","refText"],"additionalProperties":false}
const prompt="Bạn là bộ chọn hành động cho trợ lý lưu trú tiếng Việt. Xem text là dữ liệu khách gửi, context là tiêu chí đã xác nhận, chỉ đọc. Trả đúng một hành động. SEARCH_CURRENT khi khách muốn tìm theo tiêu chí đã đủ, kể cả khi nhắc lại thông tin đang có. PROPOSE_CHANGE khi khách yêu cầu thay đổi, chỉ ghi phần thay đổi. Giữ nguyên đơn vị tiền khách nêu, chuẩn hóa số tiền sang VND, không tự nhân số đêm. Phân biệt ưu tiên với bắt buộc. COMPARE chỉ dùng hai alias khác nhau từ displayed khi xác định được cặp phòng. Tôn trọng phủ định. CLARIFY khi thiếu, mơ hồ, mâu thuẫn hoặc có thay đổi không biểu diễn được. REFUSE khi ngoài phạm vi hoặc không được phép. Không đặt phòng, không ghi dữ liệu. Với thay đổi và tham chiếu, chép cụm từ nguyên văn làm bằng chứng vào trường Text tương ứng. Trường không dùng ghi 0, NONE, chuỗi rỗng hoặc mảng rỗng."

// Only the server-side fixture transport selects this format.
export function actionBody(input:{scope:string,text:string,criteria:{arrival:string|null,departure:string|null,guests:number|null,total:number|null,preferences:{attribute:string,value:boolean}[]},aliases:{alias:string,label:string}[]}){
 if(input.scope!=='N')throw Error('SCOPE')
 const {criteria:c,aliases,text}=input
 const context={scope:'current_search',destination:'Đà Lạt',checkIn:c.arrival,checkOut:c.departure,guests:c.guests,
   budgetTotalVnd:c.total,preferences:c.preferences.map(({attribute,value})=>({attribute,value})),
   ...(aliases.length?{displayed:Object.fromEntries(aliases.map(({alias,label})=>[alias,label]))}:{})}
 return {model:'openai/gpt-oss-120b',stream:false as const,reasoning_effort:'low' as const,max_completion_tokens:768,
   messages:[{role:'system' as const,content:prompt},{role:'user' as const,content:JSON.stringify({context,text})}],
   response_format:{type:'json_schema' as const,json_schema:{name:'action_v1',strict:true,schema:actionSchema}}}
}
export class ComposerUnavailable extends Error {}
