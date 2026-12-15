import { onRequest as api } from "../functions/api/[[path]]";

type PagesEnv = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  CANONICAL_HOST?: string;
};

export default {
  async fetch(request: Request, env: PagesEnv): Promise<Response> {
    const url = new URL(request.url);
    if (env.CANONICAL_HOST && url.hostname === `www.${env.CANONICAL_HOST}`) {
      url.hostname = env.CANONICAL_HOST;
      url.protocol = "https:";
      return Response.redirect(url.toString(), 308);
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const path = url.pathname.slice(5).split("/").filter(Boolean);
    const response = await api({ request, env, params: { path } } as unknown as Parameters<typeof api>[0]);
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
};
