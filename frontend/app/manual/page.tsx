import type { Metadata } from "next";
import DeveloperPortal from "@/components/docs/DeveloperPortal";

export const metadata: Metadata = { title: "User manual · Future Atlas" };

export default function ManualPage() {
  return <DeveloperPortal tab="manual" />;
}
