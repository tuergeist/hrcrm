import { notFound } from "next/navigation";
import { CompanyDetailSections } from "@/components/company-detail-sections";
import { getCompanyDetail } from "@/server/db/company";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const company = await getCompanyDetail(id).catch(() => null);
  if (!company) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{company.name}</h1>
      <CompanyDetailSections company={company} />
    </div>
  );
}
