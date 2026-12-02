import {feedbackInput} from '../../../lib/feedback.mjs';
import {randomToken,tokenHash} from '../../../lib/domain.mjs';
import {db} from '../../../lib/db.mjs';
import {jsonBody,limit,respond} from '../../../lib/http.mjs';
export async function POST(request){return respond(async()=>{
 await limit(request,'feedback',5);
 const value=feedbackInput(await jsonBody(request,8192)),sql=db();
 const receipt = request.headers.get("x-dhun-review-replies") === "1" ? randomToken() : null;
 await sql`INSERT INTO dhun.feedback (name,rating,review,improvement,platform,version,receipt_hash) VALUES(${value.name},${value.rating},${value.review},${value.improvement},${value.platform},${value.version},${receipt ? tokenHash(receipt) : null})`;
 return{ok:true,receipt};
});}
