import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {missing} from '../../core/http.js'

// Stands in for object storage. Rows keep the key, this folder keeps the bytes.
const store=fileURLToPath(new URL('../../../../../packages/design-tokens/assets/',import.meta.url))
const known=/^catalog\/(v1|demo)\/([A-Za-z0-9][A-Za-z0-9-]*\.(webp|png))$/
@Injectable()
export class ImagesService{
  constructor(private readonly db:PrismaClient){}
  /** The database decides which photo exists and which file it is. */
  async read(id:string){
    const where={where:{id,active:true},select:{objectKey:true}}
    const row=await this.db.roomImage.findFirst(where)??await this.db.attractionImage.findFirst(where)??await this.db.restaurantImage.findFirst(where)
    const [,folder,file,type]=row?.objectKey.match(known)??[]
    const bytes=file?await readFile(store+(folder==='demo'?'demo/':'')+file).catch(()=>null):null
    return bytes?{bytes,type:'image/'+type}:missing()
  }
}
