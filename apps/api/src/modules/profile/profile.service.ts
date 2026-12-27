import {Injectable} from '@nestjs/common'
import {type GuestProfile,PrismaClient} from '@prisma/client'
import {fail} from '../../core/http.js'
import {transaction} from '../../core/transaction.js'

export type ProfileInput={displayName:string|null,phone:string|null,cityIds:string[],attributes:string[],expectedVersion:number}
/** Version 0 means the guest has not answered yet. */
const view=(row:GuestProfile|null)=>({displayName:row?.displayName??null,phone:row?.phone??null,cityIds:row?.cityIds??[],attributes:row?.attributes??[],version:row?.version??0})
@Injectable()
export class ProfileService{
  constructor(private readonly db:PrismaClient){}
  async read(ownerId:string){return view(await this.db.guestProfile.findUnique({where:{ownerId}}))}
  save(ownerId:string,{expectedVersion,...answers}:ProfileInput){
    return transaction(this.db,async tx=>{
      if(await tx.location.count({where:{id:{in:answers.cityIds}}})!==answers.cityIds.length)fail(400,'INVALID_INPUT','cityIds')
      const {count}=expectedVersion?
        await tx.guestProfile.updateMany({where:{ownerId,version:expectedVersion},data:{...answers,version:{increment:1},updatedAt:new Date()}}):
        await tx.guestProfile.createMany({data:[{...answers,ownerId}],skipDuplicates:true})
      if(!count)fail(409,'VERSION_STALE')
      return view(await tx.guestProfile.findUniqueOrThrow({where:{ownerId}}))
    })
  }
}
