import { redirect } from "next/navigation";

function firstQueryValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function EstimationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const estimateId = firstQueryValue(params.estimate).trim();
  redirect(estimateId ? `/approval?estimate=${encodeURIComponent(estimateId)}` : "/approval");
}
