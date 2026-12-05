import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { getAdminSessionAuthorizationHeader } from "./lib/adminSession";
import "./index.css";
import { governmentAccessToken, prepareGovernmentPrivateAccess, isGovernmentPrivatePath } from "./lib/governmentAccess";

prepareGovernmentPrivateAccess();

const queryClient = new QueryClient();

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    console.error("[API Query Error] Request retained in the current view", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    console.error("[API Mutation Error] Request retained in the current view", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      async fetch(input, init) {
        const headers = new Headers(init?.headers);
        const adminSessionHeader = getAdminSessionAuthorizationHeader();
        const requestUrl=typeof input==="string"?input:input instanceof URL?input.href:input.url;
        const governmentRequest=/\/api\/trpc\/governmentIntelligence\./.test(requestUrl);
        if(/^\/government\/client\/?$/.test(window.location.pathname)&&governmentRequest){
          headers.set("X-Government-Client","1");
        }else if(isGovernmentPrivatePath()&&governmentRequest){
          const token=governmentAccessToken();
          if(token)headers.set("X-Government-Access",token);
        }else Object.entries(adminSessionHeader).forEach(([name, value]) => headers.set(name, value));

        const response=await globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
          headers,
          ...(governmentRequest?{cache:"no-store" as const}:{}),
        });
        if(governmentRequest&&!response.headers.get("content-type")?.toLowerCase().includes("json")){
          throw new Error("The workspace server returned a page instead of an API response. Refresh and try again.");
        }
        return response;
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
