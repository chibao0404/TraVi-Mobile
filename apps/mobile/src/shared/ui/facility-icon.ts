import type {MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'

const icons:[RegExp,MaterialDesignIconsIconName][]=[[/biển/i,'beach'],[/bể bơi/i,'pool'],[/tắm khoáng|tắm bùn/i,'hot-tub'],[/sân bay/i,'airplane'],[/sân thượng/i,'image-filter-hdr'],
  [/^(?:có )?(?:spa|massage)/i,'spa-outline'],[/nướng/i,'grill-outline'],[/yoga/i,'yoga'],[/tennis/i,'tennis'],[/cầu lông/i,'badminton'],[/karaoke/i,'microphone-variant'],[/xông hơi/i,'heat-wave'],
  [/gym/i,'dumbbell'],[/xe đạp/i,'bike'],[/đỗ xe/i,'parking'],[/quầy bar/i,'glass-cocktail'],[/gia đình/i,'human-male-female-child'],[/nhà hàng/i,'silverware-fork-knife'],[/cà phê/i,'coffee-outline'],
  [/thang máy/i,'elevator-passenger-outline'],[/^cách |trung tâm/i,'map-marker-outline'],[/bàn làm việc/i,'desk'],[/wi-?fi/i,'wifi'],[/giường/i,'bed-outline'],[/cửa sổ/i,'window-closed-variant'],[/hủy/i,'calendar-remove-outline'],
  [/đã lưu/i,'heart-outline'],
  [/giặt/i,'washing-machine'],[/ghế tắm nắng/i,'umbrella-beach-outline'],[/sự kiện/i,'party-popper'],[/phòng họp/i,'account-group-outline'],[/đổi tiền/i,'cash'],[/photocopy/i,'printer-outline'],
  [/thuê ô tô/i,'car-outline'],[/thuê xe máy/i,'motorbike'],[/xe đưa đón/i,'bus'],[/dọn phòng/i,'broom'],[/khu đi bộ/i,'walk'],[/lễ tân/i,'bell-outline'],[/hành lý/i,'bag-suitcase-outline'],
  [/khuyết tật/i,'wheelchair-accessibility'],[/picnic/i,'tree-outline']]
/** The picture of one line on a hotel card. The words come from the server. */
export const facilityIcon=(text:string):MaterialDesignIconsIconName=>icons.find(([name])=>name.test(text))?.[1]??'check'
