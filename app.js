(() => {
 const $=s=>document.querySelector(s); const modal=$("#authModal"),content=$("#authContent"),msg=$("#authMessage");
 const API=window.BL_CONFIG?.API_BASE||""; $("#year").textContent=new Date().getFullYear();
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function say(t,kind=""){msg.textContent=t;msg.className="form-note "+kind;}
 async function openGuest(){modal.hidden=false;say("");content.innerHTML=`<h2>চ্যাটে প্রবেশ করুন</h2><p class="form-note">কোনো অ্যাকাউন্ট, Username, Password বা Email লাগবে না।</p><form id="guestForm"><div class="field"><label>আপনার বিভাগ</label><select name="department" id="guestDepartment" required><option value="">বিভাগ লোড হচ্ছে…</option></select></div><div class="field"><label>Academic Session</label><select name="session" id="guestSession" required><option value="">সেশন লোড হচ্ছে…</option></select></div><label class="consent"><input type="checkbox" name="agree" required> আমি কমিউনিটি গাইডলাইন মেনে চলতে সম্মত।</label><button class="btn btn-primary" type="submit">চ্যাট শুরু করুন</button></form>`;
 if(!API||API.includes("REPLACE-WITH")){say("Backend URL এখনো সেট করা হয়নি।", "error");return;}
 try{const r=await fetch(API+"/api/departments");const d=await r.json();if(!r.ok)throw Error(d.error||"তথ্য লোড হয়নি");
  $("#guestDepartment").innerHTML='<option value="">বিভাগ নির্বাচন করুন</option>'+(d.departments||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
  $("#guestSession").innerHTML='<option value="">সেশন নির্বাচন করুন</option>'+(d.sessions||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("");
  if(!(d.departments||[]).length)say("Database-এ এখনো কলেজের বিভাগ যোগ করা হয়নি।", "error");
 }catch(e){say("Backend সংযোগ হয়নি: "+e.message,"error");return;}
 $("#guestForm").addEventListener("submit",async e=>{e.preventDefault();const btn=e.currentTarget.querySelector("button");btn.disabled=true;try{const r=await fetch(API+"/api/guest",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({departmentId:$("#guestDepartment").value,sessionId:$("#guestSession").value})});const d=await r.json();if(!r.ok)throw Error(d.error||"প্রবেশ করা যায়নি");sessionStorage.setItem("bl_guest_token",d.token);sessionStorage.setItem("bl_guest_id",d.guestId);sessionStorage.setItem("bl_department",$("#guestDepartment").value);sessionStorage.setItem("bl_session",$("#guestSession").value);location.href="chat.html";}catch(err){say(err.message,"error");btn.disabled=false;}});
 }
 document.querySelectorAll('[data-open="guest"]').forEach(b=>b.addEventListener("click",openGuest));
 $("#closeModal").addEventListener("click",()=>modal.hidden=true);modal.addEventListener("click",e=>{if(e.target===modal)modal.hidden=true;});
 $("#menuBtn").addEventListener("click",()=>document.querySelector(".nav nav")?.classList.toggle("mobile-open"));
})();
