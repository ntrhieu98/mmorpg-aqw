import { useEffect, useRef, useState } from 'react';
import { useGameStore, type ChatEntry } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { BlockButtons, PRIMARY, Popup } from '../PlayerActions.js';

const senderColor = (channel: ChatEntry['channel']) =>
  channel === 'system'
    ? 'font-bold text-amber-300'
    : channel === 'whisper'
      ? 'font-bold text-fuchsia-300'
      : channel === 'guild'
        ? 'font-bold text-lime-300'
        : channel === 'party'
          ? 'font-bold text-sky-300'
          : channel === 'emote'
            ? 'italic text-emerald-300'
            : 'font-bold text-slate-200';

/** Idle: a few see-through lines that let clicks through. Hover or focus the input to expand. */
export function ChatPanel({ className }: { className: string }) {
  const chatLog = useGameStore((s) => s.chatLog);
  const privateData = useGameStore((s) => s.privateData);
  const whisperTo = useGameStore((s) => s.whisperTo);
  const stopWhisper = useGameStore((s) => s.stopWhisper);
  const startWhisper = useGameStore((s) => s.startWhisper);
  const blocked = useGameStore((s) => s.social?.blocked);
  const [chatText, setChatText] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'zone' | 'party' | 'guild' | 'whisper'>('all');
  const chatInputRef = useRef<HTMLInputElement>(null);
  // Kept here, not in the chat row: the menu must survive its line scrolling out of the log
  const [senderMenu, setSenderMenu] = useState<{ characterId: string; name: string; left: number; bottom: number } | null>(null);

  useEffect(() => {
    if (!whisperTo) return;
    // The echoed whisper must not be hidden by a channel filter
    setChatFilter((f) => (f === 'whisper' ? f : 'all'));
    chatInputRef.current?.focus();
  }, [whisperTo]);

  const blockedIds = new Set(blocked?.map((p) => p.characterId));
  const filteredChat = chatLog.filter((c) => {
    if (c.fromId && blockedIds.has(c.fromId)) return false;
    if (chatFilter === 'all') return true;
    return c.channel === chatFilter || c.channel === 'system';
  });

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatText.trim();
    if (!txt) return;
    // Without a recipient a private message must not leave the client
    if (chatFilter === 'whisper' && !whisperTo && !txt.startsWith('/')) {
      useGameStore.getState().showToast('Choose a friend to whisper, or use /w Name message', 'error');
      return;
    }
    gameClient.sendIntent({
      type: 'chat_send',
      channel: whisperTo ? 'whisper' : chatFilter === 'all' ? 'zone' : chatFilter,
      targetName: whisperTo?.name,
      text: txt,
    });
    setChatText('');
  };

  const logRef = useRef<HTMLDivElement>(null);
  const showNewest = (e: React.SyntheticEvent<HTMLDivElement>) => {
    const panel = e.currentTarget;
    if (logRef.current && !panel.matches(':hover, :focus-within')) logRef.current.scrollTop = 0;
  };

  // The open sender menu takes focus away, so it has to hold the panel open itself
  const open = senderMenu !== null;

  return (
    <>
      <div
        // Scrolled-up history must not stay on screen once the panel collapses
        onPointerLeave={showNewest}
        onBlur={showNewest}
        className={`group/chat flex max-w-full flex-col rounded-lg border border-transparent p-1 text-xs hover:pointer-events-auto hover:w-[340px] hover:border-amber-500/50 hover:bg-[#120d1a]/95 focus-within:pointer-events-auto focus-within:w-[340px] focus-within:border-amber-500/50 focus-within:bg-[#120d1a]/95 ${
          open ? 'pointer-events-auto w-[340px] border-amber-500/50 bg-[#120d1a]/95' : 'pointer-events-none w-[190px]'
        } ${className}`}
      >
        <div
          className={`mb-1 flex-wrap items-center gap-1 group-hover/chat:flex group-focus-within/chat:flex ${open ? 'flex' : 'hidden'}`}
        >
          {(['all', 'zone', 'party', 'guild', 'whisper'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={chatFilter === tab}
              onClick={() => {
                setChatFilter(tab);
                if (tab !== 'whisper') stopWhisper();
              }}
              className={`rounded px-2 py-0.5 font-bold uppercase ${
                chatFilter === tab ? 'bg-amber-500/30 text-amber-200' : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        {/* column-reverse keeps the newest line in view without scroll code */}
        <div
          ref={logRef}
          className={`flex flex-col-reverse pr-1 leading-4 [text-shadow:0_1px_2px_#000,0_0_3px_#000] group-hover/chat:h-40 group-hover/chat:max-h-[25vh] group-hover/chat:overflow-y-auto group-focus-within/chat:h-40 group-focus-within/chat:max-h-[25vh] group-focus-within/chat:overflow-y-auto ${
            open ? 'h-40 max-h-[25vh] overflow-y-auto' : 'max-h-12 overflow-hidden'
          }`}
        >
          <div className="space-y-0.5">
            {filteredChat.map((m) => (
              <div key={m.id} className="break-words">
                {m.fromId && privateData && m.fromId !== privateData.characterId ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className={`cursor-pointer hover:underline ${senderColor(m.channel)}`}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setSenderMenu({
                        characterId: m.fromId!,
                        name: m.from,
                        left: Math.max(8, Math.min(rect.left, window.innerWidth - 208)),
                        bottom: window.innerHeight - rect.top + 4,
                      });
                    }}
                  >
                    {m.from}:
                  </button>
                ) : (
                  <span className={senderColor(m.channel)}>{m.from}:</span>
                )}{' '}
                <span className="text-slate-100">{m.text}</span>
              </div>
            ))}
          </div>
        </div>
        {whisperTo && (
          <div className="mt-1 flex items-center justify-between gap-2 font-bold text-fuchsia-300">
            <span className="truncate">Whisper to {whisperTo.name}</span>
            <button type="button" onClick={stopWhisper} aria-label="Cancel whisper" className="pointer-events-auto shrink-0 text-slate-300 hover:text-white">
              Cancel ✕
            </button>
          </div>
        )}
        <form onSubmit={handleChatSubmit} className="pointer-events-auto mt-1 flex gap-1">
          <input
            ref={chatInputRef}
            data-testid="chat-input"
            aria-label={whisperTo ? `Whisper to ${whisperTo.name}` : 'Chat message'}
            type="text"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Chat, /w Name, /join map"
            className="w-full min-w-0 rounded border border-slate-600 bg-slate-950/70 px-2 py-1 text-xs text-white placeholder-slate-400 focus:border-amber-400 focus:bg-slate-950"
          />
          <button type="submit" className={PRIMARY}>
            Send
          </button>
        </form>
      </div>

      {senderMenu && (
        <Popup
          key={senderMenu.characterId}
          label={`Actions for ${senderMenu.name}`}
          className="m-0 w-[200px] backdrop:bg-transparent"
          style={{ left: senderMenu.left, bottom: senderMenu.bottom, top: 'auto', right: 'auto' }}
          onClose={() => setSenderMenu(null)}
        >
          {(close) => (
            <div className="flex flex-wrap items-center gap-1">
              <b className="w-full truncate text-amber-200">{senderMenu.name}</b>
              <button
                type="button"
                className={PRIMARY}
                onClick={() => {
                  close();
                  startWhisper(senderMenu.name);
                }}
              >
                Whisper
              </button>
              <BlockButtons player={senderMenu} onBlockChange={close} onReport={close} />
            </div>
          )}
        </Popup>
      )}
    </>
  );
}
