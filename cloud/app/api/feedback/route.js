import {feedbackInput} from '../../../lib/feedback.mjs';
import {db} from '../../../lib/db.mjs';
import {jsonBody,limit,respond} from '../../../lib/http.mjs';
export async function POST(request){return respond(async()=>{
 await limit(request,'feedback',5);
 const value=feedbackInput(await jsonBody(request,8192)),sql=db();
 await sql`INSERT INTO dhun.feedback (name,rating,review,improvement,platform,version) VALUES(${value.name},${value.rating},${value.review},${value.improvement},${value.platform},${value.version})`;
 return{ok:true};
});}
