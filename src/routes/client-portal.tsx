import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/client-portal")({
  beforeLoad: () => {
    throw redirect({ to: "/c" });
  },
});
