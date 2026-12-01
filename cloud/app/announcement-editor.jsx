'use client';
import {useState} from 'react';
export default function AnnouncementEditor({api}){
 const [notice,setNotice]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function run(action){setBusy(true);try{const data=await action();setNotice(data.announcement);setStatus(data.announcement?'Announcement saved. Devices refresh when opened; allow up to 15 minutes.':'No active announcement.');}catch(error){setStatus(error.message);}finally{setBusy(false);}}
 return <section className="card full"><h2>In-app announcements</h2><p>Shown to updated apps, including guests. Messages are public; never include personal details. Dismissal stays on the device. Saving replaces the current message.</p>
 <button className="secondary" disabled={busy} onClick={()=>run(()=>api('announcement'))}>Load current message</button>
 {notice&&<blockquote><strong>{notice.title}</strong><p>{notice.message}</p><small>Until {new Date(notice.expiresAt).toLocaleString()} · {notice.audience} · {notice.platforms.join(', ')}</small></blockquote>}
 <form onSubmit={event=>{event.preventDefault();const f=new FormData(event.currentTarget);run(()=>api('announcement',{title:f.get('title'),message:f.get('message'),action:f.get('action'),audience:f.get('audience'),platforms:f.getAll('platform'),expiresAt:new Date(f.get('expires')).toISOString()}));}}>
 <label>Title<input name="title" required maxLength={80}/></label><label>Message<textarea name="message" required maxLength={500}/></label>
 <label>Audience<select name="audience"><option value="all">Everyone</option><option value="guest">Guests</option><option value="signedin">Signed-in users</option></select></label>
 <fieldset><legend>Platforms</legend>{['android','windows','mac','ios'].map(p=><label key={p}><input type="checkbox" name="platform" value={p} defaultChecked/>{p}</label>)}</fieldset>
 <label>Button<select name="action"><option value="none">No button</option><option value="signin">Sign in / Profile</option><option value="download">Download page</option><option value="privacy">Privacy</option><option value="feedback">Send feedback</option></select></label>
 <label>Expires at (your local time)<input type="datetime-local" name="expires" required/></label><button disabled={busy}>Save announcement</button></form>
 <button className="secondary" disabled={busy} onClick={()=>run(()=>api('announcement-clear',{}))}>Remove announcement</button><p role="status">{status}</p></section>;
}
