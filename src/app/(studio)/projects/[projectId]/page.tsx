import { Suspense } from "react";
import { ProjectWorkspace } from "@/components/studio/ProjectWorkspace";
import { Loading } from "@/components/ui/Loading";
import { parseEnv } from "@/lib/env";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <Suspense fallback={<Loading label="Loading project workspace" />}>
      <ProjectWorkspace key={projectId} projectId={projectId} cloudUploads={parseEnv().STORAGE_PROVIDER === "supabase"} />
    </Suspense>
  );
}
