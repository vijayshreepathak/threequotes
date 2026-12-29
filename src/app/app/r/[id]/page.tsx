import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RequestDesk } from "@/components/request-desk";
import { TopBar } from "@/components/top-bar";
import { requireSession } from "@/lib/auth";
import { getRequest, vendorBook } from "@/lib/requests";
import { UserError } from "@/lib/types";
import { appUrl } from "@/lib/url";

export const metadata: Metadata = { title: "Request" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession(`/app/r/${id}`);
  const view = await getRequest(session.workspaceId, id).catch((err) => { if (err instanceof UserError) notFound(); throw err; });
  const book = view.status === "draft" || view.status === "open" ? await vendorBook(session.workspaceId) : [];
  return (
    <>
      <TopBar session={session} page="requests" />
      <RequestDesk initial={view} origin={await appUrl()} buyer={session.workspaceName} book={book} />
    </>
  );
}
