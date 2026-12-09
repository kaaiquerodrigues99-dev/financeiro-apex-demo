export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      const headers = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
      if (request.method !== "GET") return new Response(null,{status:405,headers:{...headers,Allow:"GET"}});
      try {
        const row = await env.DB.prepare("SELECT 1 AS ok").first();
        const ready = row?.ok === 1;
        return Response.json({status:ready?"ok":"unavailable",database:ready?"connected":"unavailable",mode:"demo"},{status:ready?200:503,headers});
      } catch {
        return Response.json({status:"unavailable",database:"unavailable",mode:"demo"},{status:503,headers});
      }
    }
    if (url.pathname.startsWith("/api/")) return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
    return env.ASSETS.fetch(request);
  }
};
