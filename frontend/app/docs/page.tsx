import type { Metadata } from "next";
import DeveloperPortal from "@/components/docs/DeveloperPortal";

export const metadata: Metadata = { title: "API documentation · Future Atlas" };

export default function DocsPage() {
  return <DeveloperPortal tab="docs" />;
}
