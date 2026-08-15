import { PageHeader } from "@/components/page-header";
import { TodayOverviewSections } from "@/components/today-overview-sections";
import { getTodayOverview } from "@/server/db/today";

export default async function TodayPage() {
  const overview = await getTodayOverview(new Date());

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Heute" />
      <TodayOverviewSections overview={overview} />
    </div>
  );
}
