import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {missing} from '../../core/http.js'

// Stands in for object storage. Rows keep the key, this folder keeps the bytes.
const store=fileURLToPath(new URL('../../../../../packages/design-tokens/assets/',import.meta.url))
// Hotel photos are too many for git. import-hotels.mjs copies them here.
const hotels=fileURLToPath(new URL('../../../../../data/hotels/images/',import.meta.url))
const known=/^catalog\/(v1|demo)\/([A-Za-z0-9][A-Za-z0-9-]*\.(webp|png))$|^catalog\/hotels\/(\d+\/(?:hotel|room-\d+)\/\d+\.webp)$/
@Injectable()
export class ImagesService{
  constructor(private readonly db:PrismaClient){}
  /** The database decides which photo exists and which file it is. */
  async read(id:string){
    const where={where:{id,active:true},select:{objectKey:true}}
    const row=await this.db.roomImage.findFirst(where)??await this.db.attractionImage.findFirst(where)??await this.db.restaurantImage.findFirst(where)
    const [,folder,file,type='webp',hotelFile]=row?.objectKey.match(known)??[]
    const path=hotelFile?hotels+hotelFile:file&&store+(folder==='demo'?'demo/':'')+file
    const bytes=path?await readFile(path).catch(()=>null):null
    return bytes?{bytes,type:'image/'+type}:missing()
  }
}
