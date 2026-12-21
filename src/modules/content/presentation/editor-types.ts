import type { ContentStatus, ContentType } from "@/modules/content/schemas";

export type EditorCategory = {
  id: string;
  name: string;
  isActive: boolean;
};

export type EditorTag = {
  id: string;
  name: string;
};

export type EditorEvent = {
  id: string;
  title: string;
};

export type EditorMedia = {
  id: string;
  isCover: boolean;
  url: string;
  altText: string;
  caption: string | null;
  sortOrder: number;
  width: number;
  height: number;
};

export type EditorContent = {
  id: string;
  type: ContentType;
  status: ContentStatus;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  categoryId: string;
  tagIds: string[];
  eventId: string | null;
  isFeatured: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  updatedAt: string;
  media: EditorMedia[];
};

export type ContentSaveResult = {
  id: string;
  updatedAt: string;
  status: ContentStatus;
};
