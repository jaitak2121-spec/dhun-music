import {currentAnnouncement} from '../../../lib/announcements.mjs';
export const dynamic='force-dynamic';
// Public, identical response for guests and accounts. No cookies, device IDs or activity writes.
export async function GET(){
  try{return Response.json({announcement:await currentAnnouncement()},{headers:{'Cache-Control':'public, max-age=60, s-maxage=300'}});}
  catch{return Response.json({announcement:null},{status:503,headers:{'Cache-Control':'no-store'}});}
}
