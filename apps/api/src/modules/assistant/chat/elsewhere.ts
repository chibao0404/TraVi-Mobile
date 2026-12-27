import {normalize} from '../intent/language.js'
import {says} from './trip-reader.js'

// Names of places guests ask for. The list only recognises the name; whether TraVi has hotels there comes from the database.
const known=[
  'Hồ Tràm','Hồ Cốc','Long Hải','Phước Hải','Bà Rịa','La Gi','Phan Rang','Ninh Chữ','Vĩnh Hy','Cam Ranh','Cam Lâm','Ninh Hòa','Đại Lãnh','Quảng Ngãi','Lý Sơn','Tam Kỳ','Lăng Cô',
  'Phong Nha','Kon Tum','Gia Nghĩa','Mai Châu','Hòa Bình','Ba Vì','Mù Cang Chải','Nghĩa Lộ','Yên Bái','Lào Cai','Bắc Hà','Điện Biên','Bắc Kạn','Hồ Ba Bể','Tuyên Quang','Móng Cái',
  'Cô Tô','Quan Lạn','Đồ Sơn','Hải Dương','Hưng Yên','Thái Bình','Nam Định','Hải Tiến','Pù Luông','Bến Tre','Trà Vinh','Vĩnh Long','Cao Lãnh','Long Xuyên','Châu Đốc','Bạc Liêu',
  'Nam Du','Thủ Dầu Một','Đồng Xoài','Cát Tiên','Cần Giờ','Tân An'
]
/** A place named in the message that is not among the cities of the database. */
export const unlistedPlace=(text:string,cities:readonly string[])=>known.find(name=>!cities.some(c=>normalize(c).includes(normalize(name)))&&says(text,name.toLowerCase()))
/** Only what is known: there is no hotel there. No other place is suggested. */
export const noHotelsAt=(name:string)=>'TraVi chưa có khách sạn ở '+name+'. Bạn muốn tìm ở nơi nào khác không?'
