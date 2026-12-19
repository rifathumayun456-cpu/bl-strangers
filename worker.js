const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const now = () => Math.floor(Date.now() / 1000);
const randomId = (n = 24) => {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
};
async function sha(value) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = [env.SITE_ORIGIN, "https://blstrangers.site.je"].filter(Boolean);
  return {
    "access-control-allow-origin": allowed.includes(origin) ? origin : (allowed[0] || "https://blstrangers.site.je"),
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "Content-Type,Authorization",
    "access-control-allow-credentials": "true",
    "vary": "Origin"
  };
}
function withCors(response, request, env) {
  const h = new Headers(response.headers);
  for (const [k,v] of Object.entries(cors(request, env))) h.set(k,v);
  return new Response(response.body, {status: response.status, headers: h});
}
async function getGuest(request, env) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const tokenHash = await sha(token);
  return env.DB.prepare("SELECT id, department_id, session_id, expires_at, blocked_until FROM guests WHERE token_hash=? AND expires_at>? LIMIT 1").bind(tokenHash, now()).first();
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return withCors(new Response(null, {status:204}), request, env);
    const url = new URL(request.url);
    try {
      if (url.pathname === "/health" && request.method === "GET") {
        const row = await env.DB.prepare("SELECT 1 AS ok").first();
        return withCors(json({success: true, service: "BL STRANGERS API", database: row?.ok === 1 ? "connected" : "error"}), request, env);
      }
      if (url.pathname === "/api/departments" && request.method === "GET") {
        const {results} = await env.DB.prepare("SELECT id,name FROM departments WHERE active=1 ORDER BY name").all();
        const sessions = await env.DB.prepare("SELECT id,label FROM academic_sessions WHERE active=1 ORDER BY label DESC").all();
        return withCors(json({departments: results || [], sessions: sessions.results || []}), request, env);
      }
      if (url.pathname === "/api/guest" && request.method === "POST") {
        const body = await request.json();
        if (!body.departmentId || !body.sessionId) return withCors(json({error:"বিভাগ ও সেশন নির্বাচন করুন।"},400),request,env);
        const dept = await env.DB.prepare("SELECT id FROM departments WHERE id=? AND active=1").bind(body.departmentId).first();
        const sess = await env.DB.prepare("SELECT id FROM academic_sessions WHERE id=? AND active=1").bind(body.sessionId).first();
        if (!dept || !sess) return withCors(json({error:"বৈধ বিভাগ ও সেশন নির্বাচন করুন।"},400),request,env);
        const id = randomId(12), token = randomId(32), created = now();
        await env.DB.prepare("INSERT INTO guests(id,token_hash,department_id,session_id,created_at,expires_at) VALUES(?,?,?,?,?,?)")
          .bind(id, await sha(token), dept.id, sess.id, created, created + 86400).run();
        return withCors(json({guestId:id, token, expiresIn:86400}),request,env);
      }
      if (url.pathname === "/api/report" && request.method === "POST") {
        const guest = await getGuest(request, env); if (!guest) return withCors(json({error:"Session expired"},401),request,env);
        const body = await request.json();
        if (!body.reportedId || !body.reason) return withCors(json({error:"Report details required"},400),request,env);
        await env.DB.prepare("INSERT INTO reports(id,reporter_id,reported_id,reason,created_at) VALUES(?,?,?,?,?)")
          .bind(randomId(12), guest.id, body.reportedId, String(body.reason).slice(0,500), now()).run();
        return withCors(json({success:true}),request,env);
      }
      if (url.pathname === "/ws/match" || url.pathname === "/ws/room") {
        if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return withCors(json({error:"WebSocket upgrade required"},426),request,env);
        const guest = await getGuest(request, env); if (!guest) return withCors(json({error:"Guest session expired"},401),request,env);
        if (guest.blocked_until > now()) return withCors(json({error:"আপনার প্রবেশ সাময়িকভাবে সীমিত।"},403),request,env);
        if (url.pathname === "/ws/match") {
          const mode = url.searchParams.get("mode") || "any";
          if (!["any","same","other"].includes(mode)) return withCors(json({error:"Invalid matching mode"},400),request,env);
          const id = env.MATCHMAKER.idFromName("global-matchmaker");
          const stub = env.MATCHMAKER.get(id);
          const headers = new Headers(request.headers);
          headers.set("X-Guest-Id", guest.id); headers.set("X-Department-Id", guest.department_id); headers.set("X-Session-Id", guest.session_id); headers.set("X-Match-Mode", mode);
          return stub.fetch(new Request(request, {headers}));
        }
        const roomId = url.searchParams.get("roomId");
        if (!roomId || !/^[a-f0-9]{24,64}$/.test(roomId)) return withCors(json({error:"Invalid room"},400),request,env);
        const stub = env.CHAT_ROOM.get(env.CHAT_ROOM.idFromName(roomId));
        const headers = new Headers(request.headers); headers.set("X-Guest-Id",guest.id);
        return stub.fetch(new Request(request,{headers}));
      }
      return withCors(json({error:"Not found"},404),request,env);
    } catch (e) {
      return withCors(json({error:"Server error", detail: env.ENVIRONMENT === "development" ? e.message : undefined},500),request,env);
    }
  }
};

export class Matchmaker {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return json({error:"WebSocket required"},426);
    const pair = new WebSocketPair(); const client = pair[0], server = pair[1];
    const guest = {id:request.headers.get("X-Guest-Id"), department:request.headers.get("X-Department-Id"), session:request.headers.get("X-Session-Id"), mode:request.headers.get("X-Match-Mode")};
    server.serializeAttachment(guest); this.ctx.acceptWebSocket(server);
    const sockets = this.ctx.getWebSockets();
    let matched = false;
    for (const other of sockets) {
      if (other === server) continue;
      const candidate = other.deserializeAttachment();
      if (!candidate || candidate.id === guest.id) continue;
      if (candidate.session !== guest.session) continue;
      const eligible = (guest.mode === "any" || (guest.mode === "same" && candidate.department === guest.department) || (guest.mode === "other" && candidate.department !== guest.department)) &&
        (candidate.mode === "any" || (candidate.mode === "same" && guest.department === candidate.department) || (candidate.mode === "other" && guest.department !== candidate.department));
      if (!eligible) continue;
      const blocked = await this.env.DB.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1").bind(guest.id,candidate.id,candidate.id,guest.id).first();
      if (blocked) continue;
      const roomId = [...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,"0")).join("");
      const roomStub = this.env.CHAT_ROOM.get(this.env.CHAT_ROOM.idFromName(roomId));
      await roomStub.fetch("https://internal/init", {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({members:[guest.id,candidate.id]})});
      try { other.send(JSON.stringify({type:"matched",roomId,partner:"Mystery Student",partnerId:guest.id})); server.send(JSON.stringify({type:"matched",roomId,partner:"Mystery Student",partnerId:candidate.id})); matched=true; break; } catch {}
    }
    if (!matched) server.send(JSON.stringify({type:"waiting",message:"আপনার জন্য একজন Stranger খোঁজা হচ্ছে…"}));
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws, message) { if (message === "cancel") ws.close(1000,"cancelled"); }
  async webSocketClose(ws) { try { ws.close(); } catch {} }
  async webSocketError(ws) { try { ws.close(1011,"error"); } catch {} }
}

export class ChatRoom {
  constructor(ctx, env) { this.ctx=ctx; this.env=env; }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/init" && request.method === "POST") { const data=await request.json(); await this.ctx.storage.put("members",data.members); return json({ok:true}); }
    if (request.headers.get("Upgrade") !== "websocket") return json({error:"WebSocket required"},426);
    const guestId=request.headers.get("X-Guest-Id"); const members=await this.ctx.storage.get("members") || [];
    if (!members.includes(guestId)) return json({error:"Not a member of this room"},403);
    const pair=new WebSocketPair(), client=pair[0], server=pair[1];
    server.serializeAttachment({guestId}); this.ctx.acceptWebSocket(server);
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws, message) {
    let data; try { data=JSON.parse(message); } catch { return; }
    if (data.type !== "message" || typeof data.body !== "string") return;
    const body=data.body.trim().slice(0,2000); if (!body) return;
    const sender=ws.deserializeAttachment()?.guestId;
    const packet=JSON.stringify({type:"message",sender,body,at:Date.now()});
    for (const socket of this.ctx.getWebSockets()) { try { socket.send(packet); } catch {} }
  }
  async webSocketClose(ws) { for (const socket of this.ctx.getWebSockets()) { try { socket.send(JSON.stringify({type:"system",message:"অন্যজন সংযোগ বিচ্ছিন্ন করেছেন।"})); } catch {} } }
  async webSocketError(ws) { try { ws.close(1011,"error"); } catch {} }
}
