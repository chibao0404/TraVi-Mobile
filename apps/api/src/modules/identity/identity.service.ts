import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {getApps,initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {randomUUID} from 'node:crypto'
import {fail} from '../../core/http.js'

type User={id:string,kind:string,email:string|null}
export type Session={user:User}
@Injectable()
export class Identity {
  constructor(private readonly db:PrismaClient){}
  async verify(header?:string):Promise<User & {expiresAt:number}>{
    const token=header?.match(/^Bearer (\S+)$/i)?.[1]
    if(!token) return fail(401,'AUTH_REQUIRED')
    if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')return fail(503,'SERVICE_UNAVAILABLE')
    const app=getApps().find(x=>x.name==='sl01')??initializeApp({projectId:'demo-ie307-sl00'},'sl01')
    const auth=getAuth(app)
    const claims=await auth.verifyIdToken(token,true).catch(()=>fail(401,'AUTH_REQUIRED'))
    const record=await auth.getUser(claims.uid).catch(()=>fail(401,'AUTH_REQUIRED'))
    const password=record.providerData.some(p=>p.providerId==='password')
    const provider=claims.firebase.sign_in_provider
    if(record.disabled || !(provider==='password'&&password || provider==='anonymous'&&!password))return fail(401,'AUTH_REQUIRED')
    const profile={kind:password?'REGISTERED':'GUEST',email:password?record.email??null:null}
    const principal=await this.db.appUser.upsert({where:{firebaseUid:claims.uid},update:profile,
      create:{...profile,id:randomUUID(),firebaseUid:claims.uid},select:{id:true,kind:true,email:true}})
    return {...principal,expiresAt:claims.exp*1000}
  }
}
