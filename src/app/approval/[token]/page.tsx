import { Suspense } from "react";
import { ClientApproval } from "@/components/ClientApproval";

export default function ApprovalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<p className="approval-loading" role="status">Loading approval link…</p>}>
      {params.then(({ token }) => <ClientApproval token={token} />)}
    </Suspense>
  );
}
