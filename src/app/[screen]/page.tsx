import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SCREENS } from "@/lib/filters";
import type { Screen } from "@/lib/types";
import Dashboard from "@/components/dashboard";
export function generateStaticParams() {
  return SCREENS.map((screen) => ({ screen }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ screen: string }>;
}) {
  const { screen } = await params;
  if (!SCREENS.includes(screen as Screen)) notFound();
  return (
    <Suspense
      fallback={
        <div className="initial-loading">
          UNRHYME STAY<span>공간의 흐름을 불러오고 있습니다.</span>
        </div>
      }
    >
      <Dashboard screen={screen as Screen} />
    </Suspense>
  );
}
