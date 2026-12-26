import type {MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {localDate} from '../../core/i18n/vi'

export const attr:Record<string,string>={desk:'Bàn làm việc',wifi:'Wi-Fi',double_bed:'Giường đôi',single_bed:'Giường đơn',large_window:'Cửa sổ lớn',wood_material:'Chất liệu gỗ',minimalist_style:'Tối giản'}
export const attrIcon:Record<string,MaterialDesignIconsIconName>={desk:'desk',wifi:'wifi',double_bed:'bed-double-outline',single_bed:'bed-single-outline',
  large_window:'window-closed-variant',wood_material:'tree-outline',minimalist_style:'circle-outline'}
export const labels=(keys:string[])=>keys.map(k=>attr[k]).join(', ')
export const dates=(a:string,b:string)=>[a,b].map(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)?localDate(x):'—').join(' → ')
