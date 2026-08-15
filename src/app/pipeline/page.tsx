import { PipelineBoard } from "@/components/pipeline-board";
import { getActivePipelineBoard } from "@/server/db/outreach-sequence";

export default async function PipelinePage() {
  const board = await getActivePipelineBoard();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Pipeline</h1>
      <PipelineBoard board={board} />
    </div>
  );
}
