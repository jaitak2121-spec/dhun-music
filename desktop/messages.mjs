const CLOUD_URL='https://dhun-cloud.vercel.app';
export function parseAnnouncement(value,platform,now=Date.now()){
 if(!value||typeof value!=='object'||!Array.isArray(value.platforms)||!value.platforms.includes(platform)||typeof value.id!=='string'||!/^[-a-f0-9]{36}$/.test(value.id)||typeof value.title!=='string'||!value.title.trim()||value.title.length>80||typeof value.message!=='string'||!value.message.trim()||value.message.length>500||!['none','signin','download','privacy','feedback'].includes(value.action)||!['all','guest','signedin'].includes(value.audience)||!(Date.parse(value.expiresAt)>now))return null;
 return value;
}
export async function fetchAnnouncement(platform){
 const response=await fetch(`${CLOUD_URL}/api/announcements`,{signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!response.ok)throw Error('Announcements unavailable.');
 const text=await response.text();if(text.length>16384)throw Error('Announcement too large.');
 return parseAnnouncement(JSON.parse(text).announcement,platform);
}
export async function sendFeedback(value,platform,version){
 if(!value||typeof value!=='object'||Object.keys(value).some(k=>!['name','rating','review','improvement'].includes(k))||typeof value.name!=='string'||!value.name.trim()||value.name.length>60||typeof value.review!=='string'||value.review.trim().length<3||value.review.length>1500||typeof value.improvement!=='string'||value.improvement.length>1500||!Number.isInteger(value.rating)||value.rating<1||value.rating>5)throw Error('Choose a rating and write a short review.');
 const response=await fetch(`${CLOUD_URL}/api/feedback`,{method:'POST',headers:{'content-type':'application/json','x-dhun-review-replies':'1'},body:JSON.stringify({...value,platform,version,agree:true}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok)throw Error('Could not send feedback. Please try later.');return response.json();
}

export async function feedbackReplies(receipts) {
 if (!Array.isArray(receipts) || receipts.length > 50 || !receipts.every(t => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t))) throw Error('Invalid review receipts.');
 const response = await fetch(CLOUD_URL+'/api/feedback/replies',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({receipts}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if (!response.ok) throw Error('Could not check replies. Please try later.');
 return response.json();
}
