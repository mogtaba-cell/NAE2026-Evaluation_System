import { redirect } from "next/navigation";
// Insights became Analytics (Dec 2026); old links still work.
export default function InsightsPage() { redirect("/analytics"); }
