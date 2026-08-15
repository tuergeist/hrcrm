import { PageHeader } from "@/components/page-header";
import { PipelineBoard } from "@/components/pipeline-board";
import { getActivePipelineBoard } from "@/server/db/outreach-sequence";

export default async function PipelinePage() {
  const board = await getActivePipelineBoard();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Pipeline" />
      <PipelineBoard board={board} />
    </div>
  );
}
