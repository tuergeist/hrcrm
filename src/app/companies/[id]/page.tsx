import { notFound } from "next/navigation";
import { CompanyDetailSections } from "@/components/company-detail-sections";
import { PageHeader } from "@/components/page-header";
import { getNextAction, type NextActionInput } from "@/lib/next-action";
import { getCompanyDetail, type CompanyDetail } from "@/server/db/company";

function toNextActionInput(company: CompanyDetail): NextActionInput {
  const { activeSequence } = company;

  return {
    activeSequence: activeSequence
      ? {
          currentStage: activeSequence.currentStage,
          hasConnectionRequest: activeSequence.connectionRequest != null,
          connectionRequestAccepted:
            activeSequence.connectionRequest?.acceptedAt != null,
          hasVideoEvent: activeSequence.videoEvent != null,
          videoViewed: activeSequence.videoEvent?.viewed ?? false,
          hasClosure: activeSequence.closure != null,
        }
      : null,
    qualified: company.qualified,
    hasActiveContact: company.contacts.some((c) => c.isActive),
  };
}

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

  const nextAction = getNextAction(toNextActionInput(company));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={company.name} />
      <CompanyDetailSections company={company} nextAction={nextAction} />
    </div>
  );
}
