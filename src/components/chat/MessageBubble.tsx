'use client';

import { memo, useState, type ReactNode } from 'react';
import { AlertCircle, Bot, Check, CheckCheck, Clock3, Reply } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/lib/chat/types';
import { ImageGrid, Lightbox } from './ImageGrid';

const URL_PATTERN = /(https?:\/\/[^\s<>"']{2,2048})/g;

/**
 * Text only: message bodies are never parsed as HTML. http(s) links become
 * anchors that open in a new tab without access to this page (noopener) and
 * without passing our URL along (noreferrer).
 */
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, i): ReactNode =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

interface Props {
  message: ChatMessage;
  mine: boolean;
  /** First bubble in a run from the same sender: gets the tail. */
  tail: boolean;
  /** Arrived live (not loaded from history): play the entrance animation. */
  animate: boolean;
  /** Read up to here by the other side (for the double ticks). */
  readByThemAt: string | null;
  replyAuthor: (senderId: string) => string;
  onReply: (message: ChatMessage) => void;
  onJumpTo: (messageId: string) => void;
  onRetry: (message: ChatMessage) => void;
}

function MessageBubbleImpl({ message, mine, tail, animate, readByThemAt, replyAuthor, onReply, onJumpTo, onRetry }: Props) {
  const [viewing, setViewing] = useState<number | null>(null);
  const images = message.attachments ?? [];
  const hasText = message.body.length > 0;
  const time = format(new Date(message.createdAt), 'HH:mm');
  const read = mine && !message.status && readByThemAt !== null && message.createdAt <= readByThemAt;

  return (
    <div className={cn('chat-row group flex px-3 sm:px-[6%]', mine ? 'justify-end' : 'justify-start', tail ? 'mt-2' : 'mt-0.5')}>
      {mine && <ReplyButton onClick={() => onReply(message)} />}
      <div
        data-message-id={message.id}
        className={cn(
          'chat-bubble max-w-[85%] pb-1 text-[14.2px] leading-[19px] sm:max-w-[65%]',
          images.length ? 'px-1 pt-1' : 'px-2 pt-1.5',
          mine ? 'chat-bubble-out' : 'chat-bubble-in',
          tail && 'chat-tail',
          animate && cn('chat-enter', mine ? 'chat-enter-out' : 'chat-enter-in'),
        )}
      >
        {message.automated && (
          <span className={cn('mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide opacity-60', images.length && 'px-1')}>
            <Bot size={12} aria-hidden="true" /> Automated message
          </span>
        )}
        {message.replyTo && (
          <button
            type="button"
            onClick={() => onJumpTo(message.replyTo!.messageId)}
            className="mb-1 block w-full rounded-md border-l-4 border-gold bg-black/10 px-2 py-1 text-left dark:bg-black/20"
          >
            <span className="block text-xs font-semibold text-gold">{replyAuthor(message.replyTo.senderId)}</span>
            <span className="line-clamp-3 block whitespace-pre-wrap break-words text-[13px] opacity-80">{message.replyTo.quote}</span>
          </button>
        )}
        <ImageGrid images={images} onOpen={setViewing} />
        {hasText && (
          <span data-body className={cn('whitespace-pre-wrap break-words [overflow-wrap:anywhere]', images.length && 'mt-1 block px-1')}>
            <Linkified text={message.body} />
          </span>
        )}
        {/* Spacer so the time never overlaps the last line, as in WhatsApp. */}
        {hasText && <span aria-hidden="true" className={cn('inline-block', mine ? 'w-[68px]' : 'w-[46px]')} />}
        <span className={cn('-mb-0.5 inline-flex select-none items-center gap-1 text-[11px] leading-none opacity-70', hasText ? 'float-right ml-2 mt-1.5' : 'mt-1 flex justify-end px-1')}>
          {time}
          {mine &&
            (message.status === 'sending' ? (
              <Clock3 size={13} aria-label="Sending" />
            ) : message.status === 'failed' ? (
              <AlertCircle size={13} className="text-red-500" aria-label="Not sent" />
            ) : read ? (
              <CheckCheck size={15} className="chat-tick-read" aria-label="Read" />
            ) : (
              <Check size={15} aria-label="Sent" />
            ))}
        </span>
        {message.status === 'failed' && (
          <button type="button" onClick={() => onRetry(message)} className="mt-1 block text-xs font-semibold text-red-500 underline">
            Not sent. Tap to retry
          </button>
        )}
      </div>
      {!mine && <ReplyButton onClick={() => onReply(message)} />}
      {viewing !== null && <Lightbox images={images} index={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

function ReplyButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Reply to this message"
      title="Reply"
      className="mx-1 self-center rounded-full p-1.5 text-gray-500 opacity-0 transition-opacity hover:bg-surface-raised hover:text-gold focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
    >
      <Reply size={15} />
    </button>
  );
}

export const MessageBubble = memo(MessageBubbleImpl);
