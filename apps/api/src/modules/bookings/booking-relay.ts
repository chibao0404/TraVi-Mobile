import type {INestApplication} from '@nestjs/common'
import type {PrismaClient} from '@prisma/client'
import {Client} from 'pg'
import {Server} from 'socket.io'
import {Identity} from '../identity/identity.service.js'

export async function relay(app:INestApplication,db:PrismaClient,connectionString:string){
  const io=new Server(app.getHttpServer(),{transports:['websocket'],serveClient:false})
  const auth=app.get(Identity)
  io.use(async(socket,next)=>{
    try{
      const token=socket.handshake.auth.token
      if(typeof token!=='string')throw Error()
      const user=await auth.verify('Bearer '+token)
      if(user.kind!=='REGISTERED')throw Error()
      const ttl=user.expiresAt-Date.now()
      if(!Number.isFinite(ttl)||ttl<=0)throw Error()
      socket.data.owner=user.id
      const timer=setTimeout(()=>socket.disconnect(true),Math.min(ttl,3600000))
      socket.once('disconnect',()=>clearTimeout(timer))
      next()
    }catch{next(Error('AUTH_REQUIRED'))}
  })
  io.on('connection',socket=>{void socket.join(socket.data.owner)})
  const listener=new Client({connectionString})
  listener.on('error',()=>console.warn('Booking relay unavailable, refetch on focus'))
  listener.on('notification',async msg=>{
    try{
      const {id,version}=JSON.parse(msg.payload??'{}')
      if(typeof id!=='string'||!Number.isInteger(version))return
      const row=await db.booking.findUnique({where:{id},select:{ownerId:true,version:true}})
      if(row?.version===version)io.to(row!.ownerId).emit('booking.changed',{id,version})
    }catch{console.warn('Skipped invalid booking hint')}
  })
  await listener.connect()
  await listener.query('LISTEN travi_booking')
  app.getHttpServer().once('close',()=>{void listener.end()})
  return io
}
