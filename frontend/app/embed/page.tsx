import { headers } from "next/headers";

import EmbedApp from "@/components/embed/EmbedApp";
import AccessRestricted from "@/components/embed/AccessRestricted";

export const dynamic = "force-dynamic";

export default async function EmbedPage() {
  // The proxy already asked the backend whether this request may be framed, and by which site.
  const allowedOrigin = (await headers()).get("x-fa-embed-origin");
  return allowedOrigin ? <EmbedApp allowedOrigin={allowedOrigin} /> : <AccessRestricted />;
}
