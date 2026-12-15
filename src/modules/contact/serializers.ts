import type {
  ContactReplyStatus,
  ContactStatus,
} from "./schemas";

export type ContactUserLike = {
  id: string;
  fullName: string;
};

export type ContactMessageLike = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  consentAt: Date;
  firstReadAt: Date | null;
  resolvedAt: Date | null;
  spamAt: Date | null;
  spamReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  firstReadByUser?: ContactUserLike | null;
  resolvedByUser?: ContactUserLike | null;
  spamByUser?: ContactUserLike | null;
};

export type ContactReplyLike = {
  id: string;
  body: string;
  recipientEmail: string;
  status: ContactReplyStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: Date;
  sentAt: Date | null;
  lastAttemptAt: Date | null;
  createdByUser: ContactUserLike | null;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function user(value: ContactUserLike | null | undefined) {
  return value ? { id: value.id, fullName: value.fullName } : null;
}

export function toContactSummary(message: ContactMessageLike) {
  return {
    id: message.id,
    name: message.name,
    email: message.email,
    subject: message.subject,
    status: message.status,
    isRead: message.firstReadAt !== null,
    createdAt: message.createdAt.toISOString(),
    resolvedAt: iso(message.resolvedAt),
    spamAt: iso(message.spamAt),
  };
}

export function toContactReply(reply: ContactReplyLike) {
  return {
    id: reply.id,
    body: reply.body,
    recipientEmail: reply.recipientEmail,
    status: reply.status,
    attempts: reply.attempts,
    providerMessageId: reply.providerMessageId,
    errorMessage: reply.errorMessage,
    createdBy: user(reply.createdByUser),
    createdAt: reply.createdAt.toISOString(),
    sentAt: iso(reply.sentAt),
    lastAttemptAt: iso(reply.lastAttemptAt),
  };
}

export function toContactDetail(
  message: ContactMessageLike,
  replies: ContactReplyLike[],
) {
  return {
    id: message.id,
    name: message.name,
    email: message.email,
    subject: message.subject,
    message: message.message,
    status: message.status,
    consentAt: message.consentAt.toISOString(),
    firstReadAt: iso(message.firstReadAt),
    firstReadBy: user(message.firstReadByUser),
    resolvedAt: iso(message.resolvedAt),
    resolvedBy: user(message.resolvedByUser),
    spamAt: iso(message.spamAt),
    spamBy: user(message.spamByUser),
    spamReason: message.spamReason,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt.toISOString(),
    replies: replies.map(toContactReply),
  };
}
