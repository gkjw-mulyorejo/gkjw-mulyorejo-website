import Image from "next/image";
import Link from "next/link";
import { formatDate } from "@/lib/format";

export type PublicGalleryCardItem = {
  slug: string;
  title: string;
  description: string | null;
  documentationDate: string;
  altText: string;
  image: { card: string; detail: string };
};

export function GalleryGrid({
  images,
  priorityCount = 4,
}: {
  images: PublicGalleryCardItem[];
  priorityCount?: number;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {images.map((image, index) => (
        <article key={image.slug} className="group">
          <Link
            href={`/galeri/${image.slug}`}
            className="block rounded-card focus-visible:outline-none"
          >
            <div className="relative aspect-square overflow-hidden rounded-card bg-surface-muted">
              <Image
                src={image.image.card}
                alt={image.altText}
                fill
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                priority={index < priorityCount}
                loading={index < priorityCount ? undefined : "lazy"}
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10 md:block">
                <p className="line-clamp-2 text-sm font-medium text-white">
                  {image.title}
                </p>
              </div>
            </div>
            <div className="mt-2 md:hidden">
              <p className="line-clamp-2 text-sm font-medium text-text">
                {image.title}
              </p>
              <p className="mt-0.5 text-xs text-text-muted">
                {formatDate(image.documentationDate)}
              </p>
            </div>
          </Link>
        </article>
      ))}
    </div>
  );
}
