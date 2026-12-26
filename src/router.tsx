import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Fetch a page's code as soon as its link is hovered or touched, so the click feels instant.
    defaultPreload: "intent",
    defaultPreloadDelay: 0,
  });

  return router;
};
