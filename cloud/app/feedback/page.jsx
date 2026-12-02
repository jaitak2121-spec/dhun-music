'use client';
import {useState} from 'react';
export default function Feedback(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [inbox,setInbox]=useState('');
 async function checkReplies(){
   try {
     const receipts=JSON.parse(localStorage.getItem('dhunReviewReceipts') || '[]');
     if(!receipts.length){setInbox('No reviews with replies enabled in this browser yet.');return;}
     const response=await fetch('/api/feedback/replies',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({receipts})});
     if(!response.ok)throw Error();
     const {replies}=await response.json();
     setInbox(replies.map(row=>row.review+' — Dhun: '+row.reply).join('\n\n') || 'No replies yet.');
   }catch{setInbox('Could not check replies. Please try again.');}
 }
 return <main><a href="/download">Dhun</a><section className="card"><h1>Help shape Dhun</h1><p>No sign-in needed. Send a private review or tell us what could improve.</p><form onSubmit={async event=>{event.preventDefault();const form=event.currentTarget,f=new FormData(form);setBusy(true);setMessage('');try{const response=await fetch('/api/feedback',{method:'POST',headers:{'content-type':'application/json','x-dhun-review-replies':'1'},body:JSON.stringify({name:f.get('name'),rating:Number(f.get('rating')),review:f.get('review'),improvement:f.get('improvement'),website:f.get('website'),platform:'web',version:'1',agree:true})});if(!response.ok)throw Error('Could not send feedback. Please try later.');const {receipt}=await response.json();form.reset();
 if(receipt){try{const saved=JSON.parse(localStorage.getItem('dhunReviewReceipts')||'[]');localStorage.setItem('dhunReviewReceipts',JSON.stringify([...saved,receipt].slice(-50)));}catch{setMessage('Feedback sent. Browser storage is unavailable for replies.');return;}}
 setMessage('Thank you. Your feedback was sent to the Dhun team.');}catch(error){setMessage(error.message);}finally{setBusy(false);}}}>
 <label>Name<input name="name" maxLength={60} required/></label><label>Rating<select name="rating" aria-label="Rating" required defaultValue=""><option disabled value="">Choose 1–5 stars</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} stars</option>)}</select></label>
 <label>Your review<textarea name="review" required minLength={3} maxLength={1500}/></label><label>What could improve? (optional)<textarea name="improvement" maxLength={1500}/></label><input type="hidden" name="website" value=""/>
 <p>By sending, you share the name you enter, rating and feedback privately with the Dhun team, plus platform, app version and submission date. Check this browser for a private reply from Dhun. Please leave out sensitive details. <a href="/#privacy">Privacy</a></p><button disabled={busy}>{busy?'Sending…':'Agree & send feedback'}</button><p role="status">{message}</p></form><button type="button" onClick={checkReplies}>Check private replies</button><p role="status" style={{whiteSpace:"pre-wrap"}}>{inbox}</p></section></main>;
}
