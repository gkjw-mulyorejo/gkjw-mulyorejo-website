import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  type ContentStatusKey,
  type ContentTypeKey,
} from "../labels";

const STATUS_VARIANTS: Record<ContentStatusKey, BadgeProps["variant"]> = {
  DRAFT: "neutral",
  SCHEDULED: "info",
  PUBLISHED: "success",
  ARCHIVED: "neutral",
};

export function ContentTypeBadge({ type }: { type: ContentTypeKey }) {
  return <Badge variant="neutral">{CONTENT_TYPE_LABELS[type]}</Badge>;
}

export function ContentStatusBadge({ status }: { status: ContentStatusKey }) {
  return (
    <Badge variant={STATUS_VARIANTS[status]}>
      {CONTENT_STATUS_LABELS[status]}
    </Badge>
  );
}
