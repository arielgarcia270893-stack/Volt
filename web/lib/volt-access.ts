type DriverBindings = {
  VOLT_DRIVER_EMAIL?: string;
  DB?: D1Database;
};
type DriverAuth =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 503 };

// The platform supplies authenticated identity headers. Never authorize
// a browser-supplied role, email entered in a form, or localStorage state.
export async function authorizeDriver(request: Request, bindings: DriverBindings): Promise<DriverAuth> {
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!userId || !email) return {ok:false,status:401};
  const expected = bindings.VOLT_DRIVER_EMAIL?.trim().toLowerCase();
  if (!expected || !bindings.DB) return {ok:false,status:503};
  if (email.trim().toLowerCase() !== expected) return {ok:false,status:403};
  const db = bindings.DB;
  try {
    let owner = await db.prepare("SELECT user_id FROM driver_access WHERE slot = ?").bind("driver").first<{user_id:string}>();
    if (!owner) {
      await db.prepare("INSERT OR IGNORE INTO driver_access (slot,user_id,claimed_at) VALUES (?,?,?)")
        .bind("driver",userId,new Date().toISOString()).run();
      owner = await db.prepare("SELECT user_id FROM driver_access WHERE slot = ?").bind("driver").first<{user_id:string}>();
    }
    if (!owner || owner.user_id !== userId) return {ok:false,status:403};
    return {ok:true,userId};
  } catch {
    return {ok:false,status:503};
  }
}

// The private site audience is the outer gate. Invited pilot riders also
// need an explicit allowlist entry and never receive driver privileges.
export async function authorizeView(req:Request,env:DriverBindings & {VOLT_PILOT_EMAILS?:string},rider:boolean){
 const driver=await authorizeDriver(req,env);
 if(driver.ok)return {...driver,actor:driver.userId,driver:true};
 if(!rider||driver.status!==403||!env.DB)return driver;
 const actor=req.headers.get("oai-authenticated-user-id");
 const email=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
 if(!actor||!email||!env.VOLT_PILOT_EMAILS?.split(",").some(v=>v.trim().toLowerCase()===email))return driver;
 const owner=await env.DB.prepare("SELECT user_id FROM driver_access WHERE slot = ?").bind("driver").first<{user_id:string}>();
 if(!owner||owner.user_id===actor)return driver;
 return {ok:true as const,userId:owner.user_id,actor,driver:false};
}
