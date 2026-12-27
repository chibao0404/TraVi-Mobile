export type Source={name:string,oldAddress:string}
/** A district guests know by another name than its city. */
const districts:Record<string,string>={
  'Huyện Sapa':'Sa Pa','Huyện Tam Đảo':'Tam Đảo','Huyện Cát Hải':'Cát Bà','Huyện Côn Đảo':'Côn Đảo','Huyện Vân Đồn':'Vân Đồn','Huyện Mộc Châu':'Mộc Châu',
  'Huyện Đồng Văn':'Đồng Văn','Huyện Kon Plông':'Măng Đen','Huyện Diễn Châu':'Diễn Châu','Huyện Nghi Xuân':'Nghi Xuân','Huyện Kim Bảng':'Kim Bảng','Huyện Yên Mỹ':'Yên Mỹ',
  'Thành phố Phan Thiết':'Phan Thiết - Mũi Né','Thành phố Tuy Hoà':'Tuy Hòa','Thị xã Hương Thủy':'Huế'
}
const provinces:Record<string,string>={'Hồ Chí Minh':'TP. Hồ Chí Minh','Hà Nội':'Hà Nội','Đà Nẵng':'Đà Nẵng','Cần Thơ':'Cần Thơ','Hải Phòng':'Hải Phòng'}
/** The source names the wrong city for these. Their coordinates lie in the city given here. */
const moved:Record<string,string>={
  'Khách sạn Sapa Emerald Hotel Lào Cai':'Sa Pa','Khách sạn Anyla Sầm Sơn Hotel Thanh Hóa':'Sầm Sơn','Khách sạn Sandals Everyday Hotel Đắk Lắk':'Tuy Hòa'
}
/** The city a guest would search for. Addresses before the 2025 merger still name it. */
export function cityOf({name,oldAddress}:Source){
  const parts=oldAddress.split(',').map(x=>x.trim()).filter(Boolean),province=parts.at(-1)!,district=parts.at(-2)??''
  return moved[name]??districts[district]??provinces[province]??district.replace(/^(Thành phố|Thị xã|Huyện|Quận)\s+/i,'')
}
