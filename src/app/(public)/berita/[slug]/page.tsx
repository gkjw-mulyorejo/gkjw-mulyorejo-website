import { Suspense } from "react";
import {
  ContentDetail,
  ContentDetailSkeleton,
} from "@/components/public/content-detail";

export default function NewsDetailPage({
  params,
}: PageProps<"/berita/[slug]">) {
  return (
    <Suspense fallback={<ContentDetailSkeleton />}>
      <ContentDetail
        params={params}
        type="NEWS"
        basePath="/berita"
        backLabel="Berita"
      />
    </Suspense>
  );
}
