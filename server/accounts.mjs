import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {requireState} from './matches.mjs';

const derive=promisify(scrypt),sessionLife=7*24*3600000;
const digest=value=>createHash('sha256').update(value).digest('hex');
export class Accounts{
 constructor(file){
  this.db=new DatabaseSync(file);this.db.exec(`PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, expiry INTEGER NOT NULL);`);
  this.attempts=new Map();this.hashing=0;
 }
 user(token){return token&&this.db.prepare('SELECT name FROM sessions WHERE token=? AND expiry>?').get(digest(token),Date.now())?.name}
 revoke(token){if(token)this.db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token))}
 clean(){
  this.db.prepare('DELETE FROM sessions WHERE expiry<=?').run(Date.now());
  for(const [key,item] of this.attempts)if(item.until<Date.now())this.attempts.delete(key);
 }
 async auth(action,body,ip){
  const {password}=body,name=typeof body.name==='string'?body.name.trim().normalize('NFC'):'';
  requireState(/^[\p{L}\p{N}_-]{2,20}$/u.test(name)&&typeof password==='string'&&password.length>=8&&password.length<=128,400,'用户名需 2–20 个字母、汉字、数字、下划线或短横线，密码需 8–128 位');
  let limit=this.attempts.get(ip);
  if(!limit||limit.until<Date.now()){limit={count:0,until:Date.now()+60000};this.attempts.set(ip,limit)}
  requireState(++limit.count<=30&&this.hashing<8,429,'请求过于频繁，请稍后再试');
  const row=this.db.prepare('SELECT * FROM users WHERE name=?').get(name);
  const salt=action==='login'&&row?row.salt:randomBytes(16).toString('hex');
  this.hashing++;let hash;
  try{hash=await derive(password,salt,64)}finally{this.hashing--}
  if(action==='register'){
   const result=this.db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(name,salt,hash.toString('hex'));
   requireState(result.changes,409,'用户名已被注册');
  }else requireState(row&&timingSafeEqual(hash,Buffer.from(row.hash,'hex')),401,'用户名或密码错误');
  const token=randomBytes(32).toString('hex'),canonical=row?.name||name;
  this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),canonical,Date.now()+sessionLife);
  return {token,name:canonical};
 }
}
