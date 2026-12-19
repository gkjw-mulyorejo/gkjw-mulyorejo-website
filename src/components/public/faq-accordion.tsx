export type FaqAccordionItem = {
  id: string;
  question: string;
  answerHtml: string;
  anchor?: string;
};

export function FaqAccordion({
  items,
  groupName,
}: {
  items: FaqAccordionItem[];
  groupName: string;
}) {
  return (
    <div className="divide-y divide-border rounded-card border border-border bg-surface px-5">
      {items.map((item) => (
        <details
          key={item.id}
          id={item.anchor ?? `faq-${item.id}`}
          name={groupName}
          className="group py-1"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left text-base font-medium text-text marker:hidden [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              className="text-lg leading-none text-accent transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <div
            className="prose-public pb-4 text-sm"
            dangerouslySetInnerHTML={{ __html: item.answerHtml }}
          />
        </details>
      ))}
    </div>
  );
}
