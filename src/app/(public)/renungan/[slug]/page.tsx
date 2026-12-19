import { Suspense } from "react";
import {
  ContentDetail,
  ContentDetailSkeleton,
} from "@/components/public/content-detail";

export default function DevotionalDetailPage({
  params,
}: PageProps<"/renungan/[slug]">) {
  return (
    <Suspense fallback={<ContentDetailSkeleton />}>
      <ContentDetail
        params={params}
        type="DEVOTIONAL"
        basePath="/renungan"
        backLabel="Renungan"
      />
    </Suspense>
  );
}
