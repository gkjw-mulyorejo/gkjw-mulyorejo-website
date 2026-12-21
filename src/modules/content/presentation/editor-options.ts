import { hasPermission } from "@/lib/auth/page-session";
import { listContentCategories, listContentTags } from "@/modules/content/service";
import { listEvents } from "@/modules/events/service";
import type { AuthSession } from "@/modules/auth/types";
import type { EditorEvent } from "./editor-types";

export async function loadEditorOptions(session: AuthSession) {
  const [categoriesResult, tagsResult] = await Promise.all([
    listContentCategories(session, { page: 1, limit: 100 }),
    listContentTags(session, { page: 1, limit: 100 }),
  ]);

  let events: EditorEvent[] = [];

  if (hasPermission(session, "events.read")) {
    try {
      const eventsResult = await listEvents(session, {
        page: 1,
        limit: 100,
        sort: "firstScheduleDate",
        order: "asc",
      });
      events = eventsResult.data.map((event) => ({
        id: event.id,
        title: event.title,
      }));
    } catch {
      // Pemilih event opsional; kegagalan memuat event tidak menghalangi editor.
      events = [];
    }
  }

  return {
    categories: categoriesResult.data.map((category) => ({
      id: category.id,
      name: category.name,
      isActive: category.isActive,
    })),
    tags: tagsResult.data.map((tag) => ({ id: tag.id, name: tag.name })),
    events,
  };
}
