"use client";
import { Suspense } from "react";
import { PageHead, Loading } from "@/components/ui";
import Analytics from "@/components/Analytics";

export default function AnalyticsPage() {
  return <>
    <PageHead title="Analytics" sub="Live numbers for every artwork, student, school and person in the evaluations. Filter to narrow every chart and table." />
    <Suspense fallback={<Loading />}><Analytics /></Suspense>
  </>;
}
