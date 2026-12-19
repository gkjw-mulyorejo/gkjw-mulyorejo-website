import { Suspense } from "react";
import {
  ContentDetail,
  ContentDetailSkeleton,
} from "@/components/public/content-detail";

export default function StaticContentPage({
  params,
}: PageProps<"/halaman/[slug]">) {
  return (
    <Suspense fallback={<ContentDetailSkeleton />}>
      <ContentDetail
        params={params}
        type="PAGE"
        basePath="/halaman"
        backLabel="Halaman"
      />
    </Suspense>
  );
}
