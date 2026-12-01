import {randomUUID} from 'node:crypto';
import {ApiError} from './domain.mjs';
import {db} from './db.mjs';
export const ANNOUNCEMENT_ACTIONS=['none','signin','download','privacy','feedback'];
export function announcementInput(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['title','message','action','audience','platforms','expiresAt'].includes(k)))throw new ApiError(400,'Invalid announcement.');
  const {title,message,action,audience,platforms,expiresAt}=body;
  if(typeof title!=='string'||!title.trim()||title.length>80||typeof message!=='string'||!message.trim()||message.length>500||!ANNOUNCEMENT_ACTIONS.includes(action)||!['all','guest','signedin'].includes(audience)||!Array.isArray(platforms)||!platforms.length||platforms.length>4||platforms.some(p=>!['android','windows','mac','ios'].includes(p))||typeof expiresAt!=='string'||!Number.isFinite(Date.parse(expiresAt)))throw new ApiError(400,'Enter a title, message, audience, platforms and expiry.');
  return {title:title.trim(),message:message.trim(),action,audience,platforms:[...new Set(platforms)],expiresAt:new Date(expiresAt).toISOString()};
}
export async function currentAnnouncement(){
  const sql=db();const [row]=await sql`SELECT payload FROM dhun.announcements WHERE slot=1 AND expires_at>now()`;
  return row?.payload??null;
}
export async function saveAnnouncement(body){
  const value=announcementInput(body),expires=Date.parse(value.expiresAt);
  if(expires<=Date.now()||expires>Date.now()+90*86400000)throw new ApiError(400,'Expiry must be within the next 90 days.');
  const announcement={id:randomUUID(),...value};const sql=db();
  await sql`INSERT INTO dhun.announcements(slot,payload,expires_at) VALUES(1,${JSON.stringify(announcement)}::jsonb,${value.expiresAt}::timestamptz) ON CONFLICT(slot) DO UPDATE SET payload=EXCLUDED.payload,expires_at=EXCLUDED.expires_at`;
  return{announcement};
}
export async function clearAnnouncement(){const sql=db();await sql`DELETE FROM dhun.announcements WHERE slot=1`;return{announcement:null};}
